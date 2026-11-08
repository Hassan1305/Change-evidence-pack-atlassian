// Continuous collection: during the quarter, nag the owner of a change while something is still
// missing, so the pack is already complete at audit time. Runs daily (scheduled trigger), on
// every update to a Change (event trigger), and on demand from the project page.
//
// Each exception produces one comment mentioning the assignee, then no repeat for the same check
// on the same change for COOLDOWN_DAYS. The last reminder times live in an issue property.
import { route } from '@forge/api';
import { jiraClient, runAsApp } from './jira/client';
import { buildEvidence } from './jira/evidence';
import { runChecks } from './checks';
import { CONTROLS } from './controls';
import { syncEvidenceDocuments } from './graph/sync';

const PROPERTY_KEY = 'change-evidence-pack';
const COOLDOWN_DAYS = 7;
const RECENTLY_DONE_DAYS = 30;
const MAX_PER_RUN = 50;

// What the owner should do for each failed check.
const FIX = {
  'no-approval': 'Record an approval: add the approvers to the Change managers and CAB fields and ask them to approve the request, or document why an emergency override was used.',
  'approval-after-work-started': 'Approval was recorded after work started. Add a comment explaining why, and get the CAB to re-confirm the change as implemented.',
  'approver-is-implementer': 'Ask a different change manager or CAB member to approve the change, so the approver and implementer are not the same person.',
  'stale-approval': 'The scope changed after approval. Ask the CAB to re-approve the change as it now stands.',
  'no-test-plan': 'Fill in the Test plan field with what was tested, where, and the evidence (test run, CI build, QA sign-off).',
  'no-rollback-plan': 'Fill in the Backout plan field: how to roll back, how long it takes, and who owns it.',
  'no-linked-change': 'Link the pull request or commit and the deployment to this change (development panel or a web link).',
};

// Sweeps every change that is open or was completed recently. projectKey limits the sweep.
export async function sweepReminders({ projectKey } = {}) {
  runAsApp();
  const scope = projectKey ? `project = "${projectKey}" AND ` : '';
  const jql = `${scope}issuetype = Change AND (statusCategory != Done OR statusCategoryChangedDate >= -${RECENTLY_DONE_DAYS}d) AND status not in (Declined, Canceled, Cancelled) ORDER BY updated DESC`;
  const res = await jiraClient().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql, fields: ['summary'], maxResults: MAX_PER_RUN }),
  });
  if (!res.ok) throw new Error(`Reminder search failed: ${res.status} ${await res.text()}`);
  const { issues } = await res.json();

  const summary = { checked: 0, reminded: [], skipped: [], graph: null };
  const forGraph = [];
  for (const issue of issues) {
    const result = await remindForIssue(issue.key);
    summary.checked++;
    if (result.sent.length) summary.reminded.push({ key: issue.key, checks: result.sent });
    else summary.skipped.push(issue.key);
    forGraph.push({ evidence: result.evidence, checks: result.checks });
  }
  summary.graph = await syncEvidenceDocuments(forGraph).catch((e) => ({ synced: 0, error: e.message }));
  console.log(`Reminder sweep: ${summary.checked} checked, ${summary.reminded.length} reminded, graph ${JSON.stringify(summary.graph)}`);
  return summary;
}

// Checks one change and posts a reminder for each exception not reminded recently.
export async function remindForIssue(issueKey) {
  runAsApp();
  const ev = await buildEvidence(issueKey);
  const checks = runChecks(ev);
  if (checks.notImplemented || checks.exceptionCount === 0) return { key: issueKey, sent: [], evidence: ev, checks };

  const state = (await getProperty(issueKey)) || { reminders: {} };
  const now = Date.now();
  const due = checks.exceptions.filter((f) => {
    const last = state.reminders[f.id];
    return !last || now - new Date(last).getTime() > COOLDOWN_DAYS * 86400_000;
  });
  if (due.length === 0) return { key: issueKey, sent: [], evidence: ev, checks };

  await postComment(issueKey, reminderBody(ev, due));
  for (const f of due) state.reminders[f.id] = new Date(now).toISOString();
  await setProperty(issueKey, state);
  return { key: issueKey, sent: due.map((f) => f.id), evidence: ev, checks };
}

function reminderBody(ev, findings) {
  const owner = ev.implementer || ev.requester;
  const content = [];
  const intro = [];
  if (owner?.accountId) intro.push({ type: 'mention', attrs: { id: owner.accountId, text: `@${owner.name}` } }, { type: 'text', text: ' ' });
  intro.push({
    type: 'text',
    text: `this change is missing evidence that an auditor will ask for. ${findings.length === 1 ? 'One item' : `${findings.length} items`} to fix before the quarter closes:`,
  });
  content.push({ type: 'paragraph', content: intro });

  content.push({
    type: 'bulletList',
    content: findings.map((f) => ({
      type: 'listItem',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: `${f.title}`, marks: [{ type: 'strong' }] },
            { type: 'text', text: ` (${f.controls.map((c) => c.label).join(', ')}): ${f.detail} ` },
            { type: 'text', text: FIX[f.id] || '', marks: [{ type: 'em' }] },
          ],
        },
      ],
    })),
  });

  content.push({
    type: 'paragraph',
    content: [{ type: 'text', text: `Posted by Change Evidence Pack. Controls: ${Object.values(CONTROLS).map((c) => `${c.standard} ${c.id}`).join('; ')}. This reminder repeats every ${COOLDOWN_DAYS} days while the item is missing.`, marks: [{ type: 'em' }] }],
  });

  return { type: 'doc', version: 1, content };
}

async function postComment(issueKey, body) {
  const res = await jiraClient().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) throw new Error(`Comment failed on ${issueKey}: ${res.status} ${await res.text()}`);
}

async function getProperty(issueKey) {
  const res = await jiraClient().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Property read failed on ${issueKey}: ${res.status}`);
  return (await res.json()).value;
}

async function setProperty(issueKey, value) {
  const res = await jiraClient().requestJira(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
  if (!res.ok) throw new Error(`Property write failed on ${issueKey}: ${res.status} ${await res.text()}`);
}
