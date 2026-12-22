// Continuous collection: during the quarter, nag the owner of a change while something is still
// missing, so the pack is already complete at audit time. Runs daily (scheduled trigger), on
// every update to a Change (event trigger), and on demand from the project page.
//
// Each change gets one comment that lists its exceptions and mentions the assignee (or the
// requester, if nobody is assigned). The same check on the same change is then not repeated for
// COOLDOWN_DAYS. The last reminder times live in an issue property.
import { route } from '@forge/api';
import { jiraClient, runAsApp } from './jira/client';
import { buildEvidence } from './jira/evidence';
import { runChecks } from './checks';
import { CONTROLS } from './controls';
import { syncEvidenceDocuments } from './graph/sync';
import { assertProjectKey } from './validate';

const PROPERTY_KEY = 'change-evidence-pack';
const COOLDOWN_DAYS = 7;
const RECENTLY_DONE_DAYS = 30;
// The sweep reads changes one page at a time and stops at whichever limit comes first:
// MAX_PER_RUN changes, or TIME_BUDGET_MS of running time. The consumer and the scheduled trigger
// may run for 600 seconds (see timeoutSeconds in manifest.yml), so the budget leaves a margin for
// the Teamwork Graph sync and for saving the result.
const PAGE_SIZE = 50;
const MAX_PER_RUN = 300;
const TIME_BUDGET_MS = 8 * 60 * 1000;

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
  // The key goes into JQL below, so its shape is checked first (see src/validate.js).
  const scope = projectKey ? `project = "${assertProjectKey(projectKey)}" AND ` : '';
  // Ordered by creation date because that never changes. Ordering by "updated" would reshuffle
  // the list while we page through it, since posting a reminder comment updates the issue.
  const jql = `${scope}issuetype = Change AND (statusCategory != Done OR statusCategoryChangedDate >= -${RECENTLY_DONE_DAYS}d) AND status not in (Declined, Canceled, Cancelled) ORDER BY created DESC`;

  const startedAt = Date.now();
  const summary = { checked: 0, reminded: [], skipped: [], failed: [], truncated: null, graph: null };
  const seen = new Set();
  let nextPageToken;

  // One loop turn handles one page (batch) of changes: fetch it, check each change, push the
  // batch to the Teamwork Graph, then ask for the next page with the token Jira handed back.
  do {
    const res = await jiraClient().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jql, fields: ['summary'], maxResults: PAGE_SIZE, ...(nextPageToken ? { nextPageToken } : {}) }),
    });
    if (!res.ok) throw new Error(`Reminder search failed: ${res.status} ${await res.text()}`);
    const page = await res.json();
    nextPageToken = page.isLast ? undefined : page.nextPageToken;

    const forGraph = [];
    for (const issue of page.issues || []) {
      if (seen.has(issue.key)) continue;
      if (summary.checked >= MAX_PER_RUN || Date.now() - startedAt > TIME_BUDGET_MS) {
        summary.truncated = `Stopped after ${summary.checked} change(s) to stay inside the run limit. Newest changes are checked first. Use \"Remind owners now\" on a single project to cover the rest.`;
        nextPageToken = undefined;
        break;
      }
      seen.add(issue.key);
      summary.checked++;
      // One change that cannot be read (deleted meanwhile, odd data) must not stop the sweep.
      try {
        const result = await remindForIssue(issue.key);
        if (result.sent.length) summary.reminded.push({ key: issue.key, checks: result.sent });
        else summary.skipped.push(issue.key);
        forGraph.push({ evidence: result.evidence, checks: result.checks });
      } catch (e) {
        console.warn(`Reminder sweep: ${issue.key} failed: ${e.message}`);
        summary.failed.push({ key: issue.key, error: e.message });
      }
    }

    const graph = await syncEvidenceDocuments(forGraph).catch((e) => ({ synced: 0, error: e.message }));
    summary.graph = mergeGraph(summary.graph, graph);
  } while (nextPageToken);

  console.log(`Reminder sweep: ${summary.checked} checked, ${summary.reminded.length} reminded, ${summary.failed.length} failed, graph ${JSON.stringify(summary.graph)}`);
  return summary;
}

// Adds up the Teamwork Graph results of the batches into one summary for the project page.
function mergeGraph(total, batch) {
  if (!total) return batch;
  return {
    synced: (total.synced || 0) + (batch.synced || 0),
    rejected: [...(total.rejected || []), ...(batch.rejected || [])],
    reason: total.reason || batch.reason,
    error: total.error || batch.error,
  };
}

// Checks one change and posts a reminder for each exception not reminded recently.
export async function remindForIssue(issueKey) {
  runAsApp();
  const ev = await buildEvidence(issueKey);
  const checks = runChecks(ev);
  // "Not verifiable" findings mean the app could not read some data. The owner of the change
  // cannot fix that, so they are shown to the auditor but nobody is nagged about them.
  const actionable = checks.exceptions.filter((f) => !f.notVerifiable);
  if (checks.notImplemented || actionable.length === 0) return { key: issueKey, sent: [], evidence: ev, checks };

  const previous = (await getProperty(issueKey)) || { reminders: {} };
  const now = Date.now();
  const due = actionable.filter((f) => {
    const last = previous.reminders?.[f.id];
    return !last || now - new Date(last).getTime() > COOLDOWN_DAYS * 86400_000;
  });
  if (due.length === 0) return { key: issueKey, sent: [], evidence: ev, checks };

  // Record the reminder BEFORE posting the comment. Two runs can look at the same change at
  // almost the same time (the daily sweep and the update trigger). Writing first makes the
  // window in which both would post much smaller, and if the write fails nothing is posted, so
  // a broken property can never cause the same comment every day. If the comment then fails,
  // the property is put back so the reminder is tried again on the next run.
  const next = { ...previous, reminders: { ...(previous.reminders || {}) } };
  for (const f of due) next.reminders[f.id] = new Date(now).toISOString();
  await setProperty(issueKey, next);
  try {
    await postComment(issueKey, reminderBody(ev, due));
  } catch (e) {
    await setProperty(issueKey, previous).catch((undoError) => console.warn(`Could not undo reminder state on ${issueKey}: ${undoError.message}`));
    throw e;
  }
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
    // The sd.public.comment property is how Jira Service Management marks a comment as an
    // internal note. Without it the reminder could show up in the customer portal and be
    // emailed to the person who raised the request. Jira ignores it outside service projects.
    body: JSON.stringify({ body, properties: [{ key: 'sd.public.comment', value: { internal: true } }] }),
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
