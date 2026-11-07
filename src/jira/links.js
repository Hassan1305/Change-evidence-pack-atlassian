// Linked code changes and deployments for an issue, from two sources:
//  1. Jira's development panel (Bitbucket, GitHub and other tools connected to Jira).
//  2. Issue remote links, which teams or automation add by hand or through the Jira API. The
//     Bitbucket event listener lives in a companion app, because Forge does not let Bitbucket
//     workspace scopes share a manifest with Jira site scopes.
import { route } from '@forge/api';
import { jiraClient } from './client';

export async function fetchLinks(issueId, issueKey) {
  const [prs, deployments, remote] = await Promise.all([
    devStatus(issueId, 'pullrequest').catch(() => []),
    devStatus(issueId, 'deployment-environment').catch(() => []),
    remoteLinks(issueKey).catch(() => []),
  ]);

  const links = [];
  for (const d of prs) {
    for (const pr of d.pullRequests || []) {
      links.push({ kind: 'pull-request', title: `${pr.name || pr.id} (${pr.status})`, url: pr.url, status: pr.status, at: pr.lastUpdate || null, source: 'development panel' });
    }
  }
  for (const d of deployments) {
    for (const dep of d.deployments || d.environments || []) {
      links.push({ kind: 'deployment', title: `${dep.displayName || dep.name || 'deployment'} (${dep.state || dep.status || ''})`, url: dep.url, status: dep.state || dep.status || null, at: dep.lastUpdated || null, source: 'development panel' });
    }
  }
  for (const r of remote) {
    const rel = (r.relationship || '').toLowerCase();
    const kind = rel.includes('deploy') ? 'deployment' : rel.includes('pull') || rel.includes('commit') ? 'pull-request' : 'link';
    links.push({ kind, title: r.object?.title || r.object?.url, url: r.object?.url, status: r.object?.status?.resolved ? 'resolved' : null, at: null, source: r.application?.name || 'remote link' });
  }
  return links;
}

async function devStatus(issueId, dataType) {
  const res = await jiraClient().requestJira(route`/rest/dev-status/latest/issue/detail?issueId=${issueId}&applicationType=bitbucket&dataType=${dataType}`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.detail || [];
}

async function remoteLinks(issueKey) {
  const res = await jiraClient().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
  if (!res.ok) return [];
  return res.json();
}

// Records a pull request or deployment against an issue as a remote link. Idempotent on globalId.
export async function addRemoteLink(issueKey, { globalId, title, url, relationship, resolved }) {
  const body = {
    globalId,
    application: { type: 'com.atlassian.bitbucket', name: 'Bitbucket' },
    relationship,
    object: { url, title, status: { resolved: Boolean(resolved) } },
  };
  const res = await jiraClient().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Remote link failed for ${issueKey}: ${res.status} ${await res.text()}`);
  return res.json();
}
