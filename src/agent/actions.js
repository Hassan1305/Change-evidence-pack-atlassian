// Rovo agent actions. Each receives the action inputs as fields on `payload` and returns JSON the
// agent turns into a natural-language answer. The same functions are exposed as MCP tools.
import { fetchChanges } from '../jira/changes';
import { buildEvidence } from '../jira/evidence';
import { runChecks } from '../checks';
import { drawSample } from '../sampling';
import { CONTROLS } from '../controls';
import { runAsUser } from '../jira/client';
import { hasText } from '../adf';
import { utcLabel } from '../time';
import { assertProjectKey, assertIssueKey } from '../validate';

const MAX_CHECKED = 50;

// "Which changes were raised in Q3 in project CHG?"
export async function listChangesInPeriod(payload) {
  runAsUser();
  const { projectKey, start, end } = period(payload);
  const changes = await fetchChanges({ projectKey, start, end });
  return {
    projectKey,
    start,
    end,
    count: changes.length,
    changes: changes.map(brief),
  };
}

// "Which Q3 changes had no approval?" / "Show me every exception this quarter."
export async function findChangeExceptions(payload) {
  runAsUser();
  const { projectKey, start, end } = period(payload);
  const checkId = normaliseCheckId(payload.checkId);
  const changes = await fetchChanges({ projectKey, start, end });
  const checked = changes.slice(0, MAX_CHECKED);
  const results = await mapLimit(checked.map((c) => c.key), 4, async (key) => runChecks(await buildEvidence(key)));

  // Keep the changes that have an exception, or a finding that needs a manual check, for the
  // requested check (or any check). The two kinds are reported apart so the agent never calls a
  // finding the app could not verify an exception.
  const pick = (list) => (checkId ? list.filter((f) => f.id === checkId) : list);
  const matching = results
    .map((r) => ({ ...r, exceptions: pick(r.exceptions), unverifiable: pick(r.unverifiable) }))
    .filter((r) => r.exceptions.length > 0 || r.unverifiable.length > 0);

  return {
    projectKey,
    start,
    end,
    checked: checked.length,
    truncated: changes.length > MAX_CHECKED ? `Only the first ${MAX_CHECKED} of ${changes.length} changes were checked.` : null,
    filter: checkId || 'all checks',
    changesWithExceptions: matching.filter((r) => r.exceptions.length > 0).length,
    changesNeedingManualCheck: matching.filter((r) => r.unverifiable.length > 0).length,
    results: matching.map((r) => ({
      key: r.key,
      summary: r.summary,
      status: r.status,
      implementer: r.implementer,
      exceptions: r.exceptions.map((f) => ({ check: f.title, detail: f.detail, controls: f.controls.map((c) => c.label) })),
      notVerifiable: r.unverifiable.map((f) => ({ check: f.title, detail: f.detail, controls: f.controls.map((c) => c.label) })),
    })),
    clean: results.filter((r) => r.exceptionCount === 0 && r.unverifiableCount === 0).map((r) => r.key),
    availableChecks: CHECK_IDS,
  };
}

// "Who approved CHG-24 and when?" / "Does CHG-25 have a rollback plan?"
export async function getChangeEvidence(payload) {
  runAsUser();
  const issueKey = String(payload.issueKey || '').trim().toUpperCase();
  if (!issueKey) throw new Error('issueKey is required, for example CHG-24');
  // The key becomes part of a REST path, so its shape is checked first.
  assertIssueKey(issueKey);
  const ev = await buildEvidence(issueKey);
  const checks = runChecks(ev);
  return {
    key: ev.key,
    summary: ev.summary,
    status: ev.status,
    changeType: ev.changeType,
    risk: ev.risk,
    requestedBy: ev.requester?.name ?? null,
    requestedAt: ev.created,
    implementedBy: ev.implementer?.name ?? null,
    workStarted: ev.actualStart,
    workFinished: ev.actualEnd,
    approversOnRecord: { changeManagers: ev.changeManagers.map((p) => p.name), cab: ev.cab.map((p) => p.name) },
    approvals: ev.approvals.map((a) => ({
      step: a.name,
      decision: a.decision,
      decidedBy: a.approvers.filter((x) => x.decision !== 'pending').map((x) => x.name),
      requestedAt: a.requested,
      decidedAt: a.completed,
    })),
    plans: {
      // hasText, not Boolean: a cleared field can still hold an empty document (see src/adf.js).
      implementationPlanRecorded: hasText(ev.plans.implementation),
      testPlanRecorded: hasText(ev.plans.test),
      rollbackPlanRecorded: hasText(ev.plans.backout),
    },
    checks: checks.findings.map((f) => ({ check: f.title, passed: f.passed, notVerifiable: f.notVerifiable, detail: f.detail, controls: f.controls.map((c) => c.label) })),
    exceptionCount: checks.exceptionCount,
    notVerifiableCount: checks.unverifiableCount,
    // All times in this answer are UTC.
    timeZone: 'UTC',
    timeline: ev.timeline.map((e) => `${utcLabel(e.at)} ${e.type}: ${e.detail}${e.actor ? ` (${e.actor})` : ''}`),
    linkedCodeAndDeployments: ev.links.map((l) => ({ kind: l.kind, title: l.title, url: l.url, source: l.source })),
    // Sources the app could not read. When this is not empty, "nothing linked" is not proven.
    linkSourcesNotReadable: (ev.linksUnavailable || []).map((u) => `${u.source} (${u.reason})`),
    link: `/browse/${ev.key}`,
  };
}

// "Draw an audit sample of 5 changes for Q4 with seed Q4-2026."
export async function drawAuditSample(payload) {
  runAsUser();
  const { projectKey, start, end } = period(payload);
  const sampleSize = Number(payload.sampleSize) || 5;
  const seed = String(payload.seed || `${start}_${end}`);
  const changes = await fetchChanges({ projectKey, start, end });
  const { sample, rule, populationHash } = drawSample(changes, { sampleSize, seed });
  return { projectKey, start, end, population: changes.length, populationHash, seed, rule, sample: sample.map((c) => ({ rank: c.rank, ...brief(c) })) };
}

// "Which control does the rollback check support?"
export function describeControls() {
  return { controls: CONTROLS, checks: CHECK_IDS };
}

// ---- helpers --------------------------------------------------------------------------------

const CHECK_IDS = ['no-approval', 'approval-after-work-started', 'approver-is-implementer', 'stale-approval', 'no-test-plan', 'no-rollback-plan', 'no-linked-change'];

function normaliseCheckId(raw) {
  if (!raw) return null;
  const s = String(raw).toLowerCase();
  if (CHECK_IDS.includes(s)) return s;
  if (/approv/.test(s) && /(before|after|work|start)/.test(s)) return 'approval-after-work-started';
  if (/(same|self|segregat|implementer)/.test(s)) return 'approver-is-implementer';
  if (/(stale|scope)/.test(s)) return 'stale-approval';
  if (/test/.test(s)) return 'no-test-plan';
  if (/(rollback|backout|fall-?back)/.test(s)) return 'no-rollback-plan';
  if (/(link|pull request|commit|deploy|trace)/.test(s)) return 'no-linked-change';
  if (/approv/.test(s)) return 'no-approval';
  return null;
}

function period(payload) {
  const projectKey = String(payload.projectKey || payload.context?.jira?.projectKey || '').trim().toUpperCase();
  if (!projectKey) throw new Error('projectKey is required, for example CHG');
  // The key is placed inside a JQL query later, so its shape is checked first.
  assertProjectKey(projectKey);
  const start = isoDate(payload.start);
  const end = isoDate(payload.end);
  if (!start || !end) throw new Error('start and end are required as YYYY-MM-DD dates');
  return { projectKey, start, end };
}

// Accepts "2026-10-01" and also a full timestamp such as "2026-10-01T00:00:00Z", keeping the date.
function isoDate(v) {
  if (!v) return null;
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

const brief = (c) => ({
  key: c.key,
  summary: c.summary,
  status: c.status,
  changeType: c.changeType,
  risk: c.risk,
  requester: c.requester,
  implementer: c.implementer,
  created: c.created,
  resolved: c.resolved,
});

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
