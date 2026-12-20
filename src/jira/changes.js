// Fetches the population of change requests for an audit period.
import { route } from '@forge/api';
import { jiraClient } from './client';
import { getFieldIds } from './fields';
import { assertProjectKey, assertIsoDate } from '../validate';
import { toMs, toUtcIso } from '../time';

const PAGE_SIZE = 100;

// Returns every Change issue in the project created inside [start, end] (ISO dates, inclusive),
// where both days are measured in UTC.
//
// Why UTC, and why two steps: JQL has no way to write a time zone. A date in JQL is read in the
// time zone of the user who runs the search, so "created >= 2026-10-01" means a different instant
// for an auditor in Sydney and one in New York, and they would get different populations (and so
// different samples) for the same period. To make the population the same for everyone we:
//   1. ask Jira for a window that is one day wider on each side (no time zone is more than
//      14 hours from UTC, so one day is always enough), and
//   2. keep only the issues whose exact "created" timestamp falls inside the UTC period.
export async function fetchChanges({ projectKey, start, end }) {
  // Validate before anything is placed in the JQL string, so input cannot change the query.
  assertProjectKey(projectKey);
  assertIsoDate(start, 'Period start');
  assertIsoDate(end, 'Period end');

  const f = await getFieldIds();
  const jql = `project = "${projectKey}" AND issuetype = Change AND created >= "${addDays(start, -1)}" AND created < "${addDays(end, 2)}" ORDER BY key ASC`;
  const fields = ['summary', 'status', 'assignee', 'reporter', 'created', 'resolutiondate', f.changeType, f.changeRisk].filter(Boolean);

  // The search API returns results in pages. Each answer carries a nextPageToken until the last page.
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

  // Step 2: the exact UTC bounds. The end bound is the first instant of the day after "end".
  const fromMs = toMs(`${start}T00:00:00Z`);
  const untilMs = toMs(`${addDays(end, 1)}T00:00:00Z`);

  return issues
    .filter((i) => {
      const createdMs = toMs(i.fields.created);
      return createdMs >= fromMs && createdMs < untilMs;
    })
    .map((i) => ({
      key: i.key,
      id: i.id,
      summary: i.fields.summary,
      status: i.fields.status?.name ?? '',
      statusCategory: i.fields.status?.statusCategory?.key ?? '',
      implementer: i.fields.assignee?.displayName ?? 'Unassigned',
      requester: i.fields.reporter?.displayName ?? '',
      created: toUtcIso(i.fields.created),
      resolved: toUtcIso(i.fields.resolutiondate),
      changeType: i.fields[f.changeType]?.value ?? '',
      risk: i.fields[f.changeRisk]?.value ?? '',
    }));
}

function addDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
