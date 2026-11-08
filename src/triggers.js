// Background entry points: the daily sweep and the per-update nudge.
import { route } from '@forge/api';
import { sweepReminders, remindForIssue } from './reminders';
import { syncEvidenceDocuments } from './graph/sync';
import { jiraClient, runAsApp } from './jira/client';

async function issueTypeName(key) {
  runAsApp();
  const res = await jiraClient().requestJira(route`/rest/api/3/issue/${key}?fields=issuetype`);
  if (!res.ok) return null;
  return (await res.json()).fields?.issuetype?.name ?? null;
}

// Scheduled trigger, once a day, across every project the app is installed in.
export async function dailyReminderSweep() {
  return sweepReminders();
}

// Fires on every update to a Change issue (the manifest filter keeps other types out). Gives the
// owner feedback within minutes of, for example, starting work without an approval.
export async function onChangeUpdated(event) {
  const key = event?.issue?.key;
  if (!key) return;
  const typeName = event?.issue?.fields?.issuetype?.name ?? (await issueTypeName(key));
  if (typeName !== 'Change') return;
  const result = await remindForIssue(key);
  await syncEvidenceDocuments([{ evidence: result.evidence, checks: result.checks }]).catch((e) => console.warn(`Graph sync failed for ${key}: ${e.message}`));
  console.log(`Change ${key} updated: ${result.sent.length ? `reminded about ${result.sent.join(', ')}` : 'nothing to remind'}`);
}
