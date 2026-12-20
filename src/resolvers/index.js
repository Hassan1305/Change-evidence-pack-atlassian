import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { fetchChanges } from '../jira/changes';
import { renderPack } from '../pdf/pack';
import { drawSample } from '../sampling';
import { buildEvidence } from '../jira/evidence';
import { runChecks } from '../checks';
import { CONTROLS } from '../controls';
import { runAsUser } from '../jira/client';
import { enqueueSweep, getLastSweep } from '../queue';
import { syncEvidenceDocuments, syncPackDocument, getConnection } from '../graph/sync';
import { assertProjectKey, assertIssueKey, assertIsoDate, isIssueKey } from '../validate';

const resolver = new Resolver();

// The most changes one "run checks" call will look at. Each change needs about seven Jira
// requests and a resolver must answer within 25 seconds, so the list is capped on the server
// no matter what the browser sends.
const MAX_CHECK_KEYS = 50;

// The project the user is looking at, as reported by Jira itself.
//
// `context` is filled in by the Forge platform and cannot be changed by the browser, unlike
// `payload`, which is whatever the page (or anyone calling the resolver by hand) sends. Anything
// that later runs with the app's own permissions must take the project from here only.
function projectFromContext(context) {
  const key = context.extension?.project?.key;
  if (!key) throw new Error('No project in context');
  return assertProjectKey(key);
}

// Asks Jira whether the current user holds a permission in a project, and throws if not.
// The call is made as the user (asUser), so Jira answers for exactly that person.
// Permission names are Jira's built-in keys, for example BROWSE_PROJECTS or ADD_COMMENTS.
async function requirePermission(projectKey, permission, action) {
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=${permission}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Could not check your permissions: ${res.status}`);
  const granted = (await res.json()).permissions?.[permission]?.havePermission === true;
  if (!granted) throw new Error(`You do not have permission to ${action} in project ${projectKey}.`);
}

// Full evidence record for one change plus its check results, used by the issue panel.
resolver.define('getEvidence', async ({ payload, context }) => {
  runAsUser();
  const issueKey = payload.issueKey || context.extension?.issue?.key;
  if (!issueKey) throw new Error('No issue key in context');
  assertIssueKey(issueKey);
  const evidence = await buildEvidence(issueKey);
  return { ...evidence, checks: runChecks(evidence) };
});

// Runs the checks over a list of changes and returns the exceptions list, worst first.
resolver.define('runChecks', async ({ payload }) => {
  runAsUser();
  // Keep only well-formed keys and cap the list. The page shows `truncated` when the cap applied.
  const requested = (Array.isArray(payload.keys) ? payload.keys : []).filter(isIssueKey);
  const keys = requested.slice(0, MAX_CHECK_KEYS);
  const truncated = requested.length > keys.length ? `Only the first ${keys.length} of ${requested.length} changes were checked. Narrow the period, or check the sample.` : null;
  const results = await mapLimit(keys, 4, async (key) => runChecks(await buildEvidence(key)));
  return { ...summariseResults(results), controls: CONTROLS, truncated };
});

// Sorts check results worst first and adds the totals the page and the PDF show.
// Exceptions (real gaps) and "not verifiable" findings (data the app could not read) are counted
// apart, so the exception total only ever reflects gaps that were actually seen.
function summariseResults(results) {
  results.sort(
    (a, b) => b.exceptionCount - a.exceptionCount || b.unverifiableCount - a.unverifiableCount || a.key.localeCompare(b.key),
  );
  const byCheck = {};
  const unverifiableByCheck = {};
  for (const r of results) {
    for (const f of r.exceptions) byCheck[f.id] = (byCheck[f.id] || 0) + 1;
    for (const f of r.unverifiable) unverifiableByCheck[f.id] = (unverifiableByCheck[f.id] || 0) + 1;
  }
  return {
    results,
    byCheck,
    unverifiableByCheck,
    totalExceptions: results.reduce((n, r) => n + r.exceptionCount, 0),
    totalUnverifiable: results.reduce((n, r) => n + r.unverifiableCount, 0),
  };
}

// Builds the whole pack for a period and attaches it as a PDF to an "Evidence pack" issue in the
// project, so the pack lives in Jira with its own audit trail. Returns where to find it.
resolver.define('exportPack', async ({ payload, context }) => {
  runAsUser();
  const projectKey = payload.projectKey || context.extension?.project?.key;
  const { start, end, sampleSize, standard } = payload;
  if (!projectKey || !start || !end) throw new Error('Project, start and end are required');
  assertProjectKey(projectKey);
  assertIsoDate(start, 'Period start');
  assertIsoDate(end, 'Period end');

  const population = await fetchChanges({ projectKey, start, end });
  // Without a seed the period itself is used, the same default the Rovo actions apply.
  const { sample, rule, seed, populationHash } = drawSample(population, { sampleSize, seed: payload.seed || `${start}_${end}` });
  const evidence = await mapLimit(sample.map((c) => c.key), 4, buildEvidence);
  const checks = summariseResults(evidence.map(runChecks));

  // Who generated the pack, and the project's display name for the cover. Neither is worth
  // failing the export for, so each falls back to a plain value when the call does not succeed.
  const [meRes, projectRes] = await Promise.all([
    api.asUser().requestJira(route`/rest/api/3/myself`, { headers: { Accept: 'application/json' } }),
    api.asUser().requestJira(route`/rest/api/3/project/${projectKey}`, { headers: { Accept: 'application/json' } }),
  ]);
  const me = meRes.ok ? await meRes.json() : {};
  const project = projectRes.ok ? await projectRes.json() : {};
  const meta = {
    projectKey,
    projectName: project.name || projectKey,
    populationHash,
    start,
    end,
    seed,
    standardLabel: STANDARD_LABELS[standard] || standard || 'not specified',
    generatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
    generatedBy: me.displayName || 'unknown user',
    rule,
  };
  const pdfBytes = await renderPack({ meta, population, sample, checks, evidence });
  const fileName = `change-evidence-pack-${projectKey}-${start}-to-${end}.pdf`;

  const packIssue = await createPackIssue({ projectKey, meta, sample, checks, fileName });
  const attachment = await attachPdf(packIssue.key, fileName, pdfBytes);
  const graphResult = await Promise.all([
    syncPackDocument({ issueKey: packIssue.key, fileName, meta, sample, checks }),
    syncEvidenceDocuments(evidence.map((ev) => ({ evidence: ev, checks: checks.results.find((r) => r.key === ev.key) }))),
  ]).then(([pack, docs]) => ({ synced: (pack.synced || 0) + (docs.synced || 0), reason: pack.reason || docs.reason || null })).catch((e) => ({ synced: 0, error: e.message }));
  return { issueKey: packIssue.key, fileName, size: pdfBytes.length, attachmentUrl: attachment?.content ?? null, sample: sample.map((c) => c.key), totalExceptions: checks.totalExceptions, graph: graphResult };
});

// Whether an admin has connected the Teamwork Graph connector on this site.
resolver.define('getGraphStatus', async () => {
  const connection = await getConnection();
  return { connected: Boolean(connection), name: connection?.name ?? null, since: connection?.since ?? null };
});

// Runs the reminder sweep for this project now, instead of waiting for the daily schedule.
//
// Security: the sweep itself runs later, in the background, with the app's own permissions
// (asApp), and it posts comments. So before queueing it we must be sure the person clicking the
// button is allowed to do that in this project. Two rules follow:
//   - the project comes from the Forge context only, never from the payload, and
//   - the caller must hold the "Add comments" permission there, checked with their own identity.
resolver.define('remindOwners', async ({ context }) => {
  const projectKey = projectFromContext(context);
  await requirePermission(projectKey, 'ADD_COMMENTS', 'post reminders');
  return enqueueSweep({ projectKey });
});

// Result of the last sweep for this project, written by the queue consumer. The result lists
// change keys and what is missing on them, so the caller must be able to browse the project.
resolver.define('getLastSweep', async ({ context }) => {
  const projectKey = projectFromContext(context);
  await requirePermission(projectKey, 'BROWSE_PROJECTS', 'view reminder results');
  return getLastSweep({ projectKey });
});

const STANDARD_LABELS = {
  iso27001: 'ISO/IEC 27001:2022 (A.8.32 Change management)',
  soc2: 'SOC 2 (CC8.1 Change management)',
  dora: 'DORA (Art. 9(4)(e) ICT change management)',
};

async function createPackIssue({ projectKey, meta, sample, checks, fileName }) {
  const text = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
  const body = {
    fields: {
      project: { key: projectKey },
      issuetype: { name: 'Task' },
      summary: `Evidence pack ${meta.start} to ${meta.end} (${meta.standardLabel.split(' (')[0]}, seed ${meta.seed})`,
      description: {
        type: 'doc',
        version: 1,
        content: [
          text(`Auditor-ready change evidence pack generated ${meta.generatedAt} by ${meta.generatedBy}. File: ${fileName}.`),
          text(`Sample: ${sample.map((c) => c.key).join(', ')}. Exceptions: ${checks.totalExceptions}.`),
          text(meta.rule),
        ],
      },
      labels: ['evidence-pack'],
    },
  };
  const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Could not create pack issue: ${res.status} ${await res.text()}`);
  return res.json();
}

async function attachPdf(issueKey, fileName, bytes) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'application/pdf' }), fileName);
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/attachments`, {
    method: 'POST',
    headers: { 'X-Atlassian-Token': 'no-check', Accept: 'application/json' },
    body: form,
  });
  if (!res.ok) throw new Error(`Could not attach PDF: ${res.status} ${await res.text()}`);
  const [attachment] = await res.json();
  return attachment;
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

// Builds the change population for a period and draws the reproducible sample.
resolver.define('listChanges', async ({ payload, context }) => {
  runAsUser();
  const projectKey = payload.projectKey || context.extension?.project?.key;
  if (!projectKey) throw new Error('No project key in context');
  const { start, end, sampleSize } = payload;
  if (!start || !end) throw new Error('Start and end dates are required');

  // fetchChanges validates the project key and both dates before using them in JQL. The search
  // runs as the user, so Jira only returns changes that person is allowed to see.
  const changes = await fetchChanges({ projectKey, start, end });
  const { sample, ranked, rule, seed, populationHash } = drawSample(changes, { sampleSize, seed: payload.seed || `${start}_${end}` });
  return { projectKey, start, end, population: changes.length, populationHash, seed, sample, ranked, rule };
});

export const handler = resolver.getDefinitions();
