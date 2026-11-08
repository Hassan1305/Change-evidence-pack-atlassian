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

const resolver = new Resolver();

// Full evidence record for one change plus its check results, used by the issue panel.
resolver.define('getEvidence', async ({ payload, context }) => {
  runAsUser();
  const issueKey = payload.issueKey || context.extension?.issue?.key;
  if (!issueKey) throw new Error('No issue key in context');
  const evidence = await buildEvidence(issueKey);
  return { ...evidence, checks: runChecks(evidence) };
});

// Runs the checks over a list of changes and returns the exceptions list, worst first.
resolver.define('runChecks', async ({ payload }) => {
  runAsUser();
  const keys = payload.keys || [];
  const results = await mapLimit(keys, 4, async (key) => runChecks(await buildEvidence(key)));
  results.sort((a, b) => b.exceptionCount - a.exceptionCount || a.key.localeCompare(b.key));
  const byCheck = {};
  for (const r of results) for (const f of r.exceptions) byCheck[f.id] = (byCheck[f.id] || 0) + 1;
  return { results, byCheck, controls: CONTROLS, totalExceptions: results.reduce((n, r) => n + r.exceptionCount, 0) };
});

// Builds the whole pack for a period and attaches it as a PDF to an "Evidence pack" issue in the
// project, so the pack lives in Jira with its own audit trail. Returns where to find it.
resolver.define('exportPack', async ({ payload, context }) => {
  runAsUser();
  const projectKey = payload.projectKey || context.extension?.project?.key;
  const { start, end, sampleSize, seed, standard } = payload;
  if (!projectKey || !start || !end) throw new Error('Project, start and end are required');

  const population = await fetchChanges({ projectKey, start, end });
  const { sample, rule } = drawSample(population, { sampleSize, seed });
  const evidence = await mapLimit(sample.map((c) => c.key), 4, buildEvidence);
  const results = evidence.map(runChecks).sort((a, b) => b.exceptionCount - a.exceptionCount || a.key.localeCompare(b.key));
  const byCheck = {};
  for (const r of results) for (const f of r.exceptions) byCheck[f.id] = (byCheck[f.id] || 0) + 1;
  const checks = { results, byCheck, totalExceptions: results.reduce((n, r) => n + r.exceptionCount, 0) };

  const me = await (await api.asUser().requestJira(route`/rest/api/3/myself`)).json();
  const meta = {
    projectKey,
    start,
    end,
    seed,
    standardLabel: STANDARD_LABELS[standard] || standard || 'not specified',
    generatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
    generatedBy: me.displayName,
    rule,
  };
  const pdfBytes = await renderPack({ meta, population, sample, checks, evidence });
  const fileName = `change-evidence-pack-${projectKey}-${start}-to-${end}.pdf`;

  const packIssue = await createPackIssue({ projectKey, meta, sample, checks, fileName });
  const attachment = await attachPdf(packIssue.key, fileName, pdfBytes);
  const graphResult = await Promise.all([
    syncPackDocument({ issueKey: packIssue.key, fileName, meta, sample, checks }),
    syncEvidenceDocuments(evidence.map((ev) => ({ evidence: ev, checks: results.find((r) => r.key === ev.key) }))),
  ]).then(([pack, docs]) => ({ synced: (pack.synced || 0) + (docs.synced || 0), reason: pack.reason || docs.reason || null })).catch((e) => ({ synced: 0, error: e.message }));
  return { issueKey: packIssue.key, fileName, size: pdfBytes.length, attachmentUrl: attachment?.content ?? null, sample: sample.map((c) => c.key), totalExceptions: checks.totalExceptions, graph: graphResult };
});

// Whether an admin has connected the Teamwork Graph connector on this site.
resolver.define('getGraphStatus', async () => {
  const connection = await getConnection();
  return { connected: Boolean(connection), name: connection?.name ?? null, since: connection?.since ?? null };
});

// Runs the reminder sweep for this project now, instead of waiting for the daily schedule.
resolver.define('remindOwners', async ({ payload, context }) => {
  const projectKey = payload.projectKey || context.extension?.project?.key;
  if (!projectKey) throw new Error('No project key in context');
  return enqueueSweep({ projectKey });
});

// Result of the last sweep for this project, written by the queue consumer.
resolver.define('getLastSweep', async ({ payload, context }) => {
  const projectKey = payload.projectKey || context.extension?.project?.key;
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
  const { start, end, sampleSize, seed } = payload;
  if (!start || !end) throw new Error('Start and end dates are required');

  const changes = await fetchChanges({ projectKey, start, end });
  const { sample, ranked, rule } = drawSample(changes, { sampleSize, seed });
  return { projectKey, start, end, population: changes.length, sample, ranked, rule };
});

export const handler = resolver.getDefinitions();
