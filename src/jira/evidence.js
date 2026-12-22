// Builds the full evidence record for one change: people, approvals, plans, and the ordered
// timeline of everything that happened to it. Used by the issue panel, the checks and the export.
import { route } from '@forge/api';
import { jiraClient } from './client';
import { getFieldIds } from './fields';
import { adfToText } from '../adf';
import { fetchLinks } from './links';
import { toUtcIso } from '../time';

export async function buildEvidence(issueKey) {
  const f = await getFieldIds();
  const [issue, changelog, requestApprovals, comments] = await Promise.all([
    getJson(route`/rest/api/3/issue/${issueKey}?expand=renderedFields`),
    getAllChangelog(issueKey),
    getApprovals(issueKey),
    getJson(route`/rest/api/3/issue/${issueKey}/comment?orderBy=created&maxResults=100`).then((r) => r.comments),
  ]);
  // links: what is linked. linksUnavailable: sources that could not be read (see links.js).
  const { links, unavailable: linksUnavailable } = await fetchLinks(issue.id, issue.key);

  const fields = issue.fields;
  // A change created without a request type is not a "request", so the approvals API answers 404
  // even when somebody approved it. Jira keeps the same records in the issue's Approvals field.
  const approvals = requestApprovals ?? fields[f.approvals] ?? [];
  const person = (u) => (u ? { accountId: u.accountId, name: u.displayName } : null);
  const people = (list) => (list || []).map(person);

  const record = {
    key: issue.key,
    id: issue.id,
    summary: fields.summary,
    description: fields.description,
    status: fields.status?.name,
    statusCategory: fields.status?.statusCategory?.key,
    // Every timestamp is converted to UTC here, once, so later code can compare and print them
    // without caring which time zone the calling user (or the app) has. See src/time.js.
    created: toUtcIso(fields.created),
    resolved: toUtcIso(fields.resolutiondate),
    changeType: fields[f.changeType]?.value ?? null,
    risk: fields[f.changeRisk]?.value ?? null,
    reason: fields[f.changeReason]?.value ?? null,
    requester: person(fields.reporter),
    implementer: person(fields.assignee),
    changeManagers: people(fields[f.changeManagers]),
    cab: people(fields[f.cab]),
    plannedStart: toUtcIso(fields[f.plannedStart]),
    plannedEnd: toUtcIso(fields[f.plannedEnd]),
    actualStart: toUtcIso(fields[f.actualStart]),
    actualEnd: toUtcIso(fields[f.actualEnd]),
    plans: {
      implementation: fields[f.implementationPlan] ?? null,
      backout: fields[f.backoutPlan] ?? null,
      test: fields[f.testPlan] ?? null,
    },
    approvals: approvals.map((a) => ({
      id: a.id,
      name: a.name,
      decision: a.finalDecision,
      requested: toUtcIso(a.createdDate?.iso8601),
      completed: toUtcIso(a.completedDate?.iso8601),
      approvers: (a.approvers || []).map((x) => ({ accountId: x.approver?.accountId, name: x.approver?.displayName, decision: x.approverDecision })),
    })),
    comments: comments.map((c) => ({ id: c.id, created: toUtcIso(c.created), author: person(c.author), body: c.body, text: adfToText(c.body) })),
    links,
    linksUnavailable,
    fieldLabels: {
      [f.implementationPlan]: 'Implementation plan',
      [f.backoutPlan]: 'Backout plan',
      [f.testPlan]: 'Test plan',
      [f.actualStart]: 'Change start date',
      [f.actualEnd]: 'Change completion date',
      [f.changeManagers]: 'Change managers',
      [f.cab]: 'CAB',
    },
  };

  record.timeline = buildTimeline(record, changelog, f);
  return record;
}

// One ordered list of events, oldest first. Field edits that matter to an audit are kept;
// noise such as rank changes is dropped.
function buildTimeline(record, changelog, f) {
  const events = [];
  const push = (at, type, actor, detail, extra = {}) => {
    if (at) events.push({ at, type, actor: actor || null, detail, ...extra });
  };

  push(record.created, 'created', record.requester?.name, `Change raised: ${record.summary}`);

  const auditedFields = new Set(['status', 'description', 'summary', 'assignee', 'reporter', 'Implementation plan', 'Backout plan', 'Test plan', 'Change start date', 'Change completion date', 'Actual start', 'Actual end', 'Change managers', 'CAB', 'Change type', 'Change risk']);
  for (const h of changelog) {
    for (const item of h.items) {
      if (!auditedFields.has(item.field)) continue;
      const type = item.field === 'status' ? 'transition' : 'field-change';
      const detail = item.field === 'status' ? `${item.fromString} → ${item.toString}` : `${item.field} changed`;
      push(toUtcIso(h.created), type, h.author?.displayName, detail, { field: item.field, fieldId: item.fieldId || null, from: item.fromString, to: item.toString });
    }
  }

  for (const a of record.approvals) {
    push(a.requested, 'approval-requested', null, `${a.name}: approval requested from ${a.approvers.map((x) => x.name).join(', ') || 'nobody'}`);
    if (a.completed) {
      const who = a.approvers.filter((x) => x.decision !== 'pending').map((x) => x.name).join(', ');
      push(a.completed, `approval-${a.decision}`, who, `${a.name}: ${a.decision}`);
    }
  }

  for (const c of record.comments) {
    push(c.created, 'comment', c.author?.name, c.text.slice(0, 200));
  }

  if (record.actualStart) push(record.actualStart, 'work-started', record.implementer?.name, 'Change start date (recorded)');
  if (record.actualEnd) push(record.actualEnd, 'work-finished', record.implementer?.name, 'Change completion date (recorded)');

  return events.sort((a, b) => new Date(a.at) - new Date(b.at));
}

async function getAllChangelog(issueKey) {
  const out = [];
  let startAt = 0;
  for (;;) {
    const page = await getJson(route`/rest/api/3/issue/${issueKey}/changelog?startAt=${startAt}&maxResults=100`);
    out.push(...page.values);
    if (page.isLast || page.values.length === 0) break;
    startAt += page.values.length;
  }
  return out;
}

// Reads the approval records of a Jira Service Management request. A 404 means "not a JSM
// request", which is not an error: null tells buildEvidence to use the Approvals field instead.
async function getApprovals(issueKey) {
  const res = await jiraClient().requestJira(route`/rest/servicedeskapi/request/${issueKey}/approval?limit=50`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Approvals failed: ${res.status} ${await res.text()}`);
  return (await res.json()).values || [];
}

async function getJson(path) {
  const res = await jiraClient().requestJira(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}
