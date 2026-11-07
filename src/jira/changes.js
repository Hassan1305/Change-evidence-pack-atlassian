// Fetches the population of change requests for an audit period.
import { route } from '@forge/api';
import { jiraClient } from './client';
import { getFieldIds } from './fields';

const PAGE_SIZE = 100;

// Returns every Change issue in the project created inside [start, end] (ISO dates, inclusive).
// Jira treats a bare date in JQL as the start of that day, so the end bound is pushed to the next day.
export async function fetchChanges({ projectKey, start, end }) {
  const f = await getFieldIds();
  const endExclusive = addDays(end, 1);
  const jql = `project = "${projectKey}" AND issuetype = Change AND created >= "${start}" AND created < "${endExclusive}" ORDER BY key ASC`;
  const fields = ['summary', 'status', 'assignee', 'reporter', 'created', 'resolutiondate', f.changeType, f.changeRisk].filter(Boolean);

  const issues = [];
  let nextPageToken;
  do {
    const body = { jql, fields, maxResults: PAGE_SIZE, ...(nextPageToken ? { nextPageToken } : {}) };
    const res = await jiraClient().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Search failed: ${res.status} ${await res.text()}`);
    const page = await res.json();
    issues.push(...page.issues);
    nextPageToken = page.isLast ? undefined : page.nextPageToken;
  } while (nextPageToken);

  return issues.map((i) => ({
    key: i.key,
    id: i.id,
    summary: i.fields.summary,
    status: i.fields.status?.name ?? '',
    statusCategory: i.fields.status?.statusCategory?.key ?? '',
    implementer: i.fields.assignee?.displayName ?? 'Unassigned',
    requester: i.fields.reporter?.displayName ?? '',
    created: i.fields.created,
    resolved: i.fields.resolutiondate,
    changeType: i.fields[f.changeType]?.value ?? '',
    risk: i.fields[f.changeRisk]?.value ?? '',
  }));
}

function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
