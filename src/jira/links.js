// Linked code changes and deployments for an issue, from two sources:
//  1. Jira's development panel. It is filled by whichever development tool is connected to Jira
//     (Bitbucket, GitHub, GitLab and so on). We first ask the panel's summary which tools hold
//     data for this issue, then ask each of them for the details, so no tool is hard-coded.
//  2. Issue remote links, which teams or automation add by hand or through the Jira API. The
//     Bitbucket event listener lives in a companion app, because Forge does not let Bitbucket
//     workspace scopes share a manifest with Jira site scopes.
//
// Important: "we could not read the data" is not the same as "there is no data". The development
// panel API is internal to Jira and can refuse an app (for example with 401, 403 or 404). When a
// source cannot be read it is listed in `unavailable`, so the check can say "not verifiable"
// instead of wrongly telling an auditor that no pull request exists.
import { route } from '@forge/api';
import { jiraClient } from './client';

// The two kinds of development data we care about: the name the development panel uses for it,
// the kind we label the link with, and the words used when it could not be read.
const DEV_DATA = [
  { dataType: 'pullrequest', kind: 'pull-request', label: 'pull requests in the development panel' },
  { dataType: 'deployment-environment', kind: 'deployment', label: 'deployments in the development panel' },
];

// Returns { links, unavailable }.
//   links:       [{ kind, title, url, status, at, source }]
//   unavailable: [{ kind, source, reason }], one entry per source that could not be read.
//                kind is 'pull-request', 'deployment' or 'any' (remote links can hold either).
export async function fetchLinks(issueId, issueKey) {
  const links = [];
  const unavailable = [];

  // Run the three reads at the same time. Each one reports its own failure instead of throwing,
  // so one unreadable source does not hide the others.
  const [panel, remote] = await Promise.all([
    devPanel(issueId).then((data) => ({ data }), (error) => ({ error })),
    remoteLinks(issueKey).then((data) => ({ data }), (error) => ({ error })),
  ]);

  if (panel.error) {
    for (const d of DEV_DATA) unavailable.push({ kind: d.kind, source: d.label, reason: panel.error.message });
  } else {
    for (const detail of panel.data.pullrequest) {
      for (const pr of detail.pullRequests || []) {
        links.push({ kind: 'pull-request', title: `${pr.name || pr.id} (${pr.status})`, url: pr.url, status: pr.status, at: pr.lastUpdate || null, source: 'development panel' });
      }
    }
    for (const detail of panel.data['deployment-environment']) {
      for (const dep of detail.deployments || detail.deploymentEnvironments || detail.environments || []) {
        links.push({ kind: 'deployment', title: `${dep.displayName || dep.name || 'deployment'} (${dep.state || dep.status || ''})`, url: dep.url, status: dep.state || dep.status || null, at: dep.lastUpdated || null, source: 'development panel' });
      }
    }
  }

  if (remote.error) {
    unavailable.push({ kind: 'any', source: 'remote links', reason: remote.error.message });
  } else {
    for (const r of remote.data) {
      // The "relationship" text of a remote link says what it is, for example "deployed by".
      const rel = (r.relationship || '').toLowerCase();
      const kind = rel.includes('deploy') ? 'deployment' : rel.includes('pull') || rel.includes('commit') ? 'pull-request' : 'link';
      links.push({ kind, title: r.object?.title || r.object?.url, url: r.object?.url, status: r.object?.status?.resolved ? 'resolved' : null, at: null, source: r.application?.name || 'remote link' });
    }
  }

  return { links, unavailable };
}

// Reads the development panel. Returns { pullrequest: [...], 'deployment-environment': [...] }
// where each array holds the "detail" entries Jira returns. Throws when the panel cannot be read.
async function devPanel(issueId) {
  // The summary lists, per kind of data, which connected tools ("instance types") have something
  // for this issue. When nothing is connected the lists are empty and we make no further calls.
  const summaryRes = await jiraClient().requestJira(route`/rest/dev-status/latest/issue/summary?issueId=${issueId}`);
  if (!summaryRes.ok) throw new Error(`HTTP ${summaryRes.status}`);
  const summary = (await summaryRes.json()).summary || {};

  const out = {};
  for (const { dataType } of DEV_DATA) {
    out[dataType] = [];
    const tools = Object.keys(summary[dataType]?.byInstanceType || {});
    for (const tool of tools) {
      const res = await jiraClient().requestJira(route`/rest/dev-status/latest/issue/detail?issueId=${issueId}&applicationType=${tool}&dataType=${dataType}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      out[dataType].push(...((await res.json()).detail || []));
    }
  }
  return out;
}

async function remoteLinks(issueKey) {
  const res = await jiraClient().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
