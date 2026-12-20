// Teamwork Graph connector: pushes a short entry for each change (key, summary, status and check
// results) and for each exported pack into the graph as documents, so Rovo search and chat can
// find "evidence for CHG-24" anywhere in the site. The connection id arrives through onConnectionChange when an admin connects the app
// (Connected apps > app > Connections > Connect) and is kept in Forge storage.
import { graph } from '@forge/teamwork-graph';
import { kvs } from '@forge/kvs';
import { route } from '@forge/api';
import { jiraClient } from '../jira/client';

const CONNECTION_KEY = 'graph-connection';
const BATCH = 100;

export async function onConnectionChange(event) {
  const body = event?.body ?? event ?? {};
  const { action, connectionId, name } = body;
  console.log(`Teamwork Graph connection ${action}: ${name} (${connectionId})`);
  if (action === 'DELETED') {
    await kvs.delete(CONNECTION_KEY);
  } else if (connectionId) {
    await kvs.set(CONNECTION_KEY, { connectionId, name, since: new Date().toISOString() });
  }
  return { success: true };
}

export async function getConnection() {
  return (await kvs.get(CONNECTION_KEY)) || null;
}

// Pushes evidence documents for the given (evidence, checks) pairs. Returns a short summary.
export async function syncEvidenceDocuments(items) {
  const connection = await getConnection();
  if (!connection) return { synced: 0, skipped: items.length, reason: 'Teamwork Graph connector not connected' };
  const baseUrl = await siteBaseUrl();
  const objects = items.map(({ evidence, checks }) => evidenceDocument(evidence, checks, baseUrl));
  return push(objects, connection.connectionId);
}

// Pushes one document for an exported pack.
export async function syncPackDocument({ issueKey, fileName, meta, sample, checks }) {
  const connection = await getConnection();
  if (!connection) return { synced: 0, skipped: 1, reason: 'Teamwork Graph connector not connected' };
  const baseUrl = await siteBaseUrl();
  const now = new Date().toISOString();
  const text = [
    `Change evidence pack for ${meta.projectKey}, period ${meta.start} to ${meta.end}, standard ${meta.standardLabel}.`,
    `Generated ${meta.generatedAt}. File ${fileName} attached to ${issueKey}.`,
    `Sample: ${sample.map((c) => c.key).join(', ')}.`,
    `Exceptions: ${checks.totalExceptions}. ${Object.entries(checks.byCheck).map(([id, n]) => `${id}: ${n}`).join('; ') || 'none'}.`,
    meta.rule,
  ].join('\n');
  const doc = baseDocument({
    id: `evidence-pack:${issueKey}`,
    displayName: `Evidence pack ${meta.projectKey} ${meta.start} to ${meta.end}`,
    url: `${baseUrl}/browse/${issueKey}`,
    createdAt: now,
    text,
    labels: ['change-evidence-pack', meta.projectKey, 'evidence-pack'],
    category: 'PDF',
  });
  return push([doc], connection.connectionId);
}

// The document for one change.
//
// Privacy: every document this app pushes is visible to everyone in the site (see the
// `permissions` block in baseDocument), including people who cannot open the change in Jira.
// Narrower visibility would need the app to also sync users and groups into the graph, which it
// does not do. So the document deliberately holds very little: the key, the summary, the status
// and the pass or exception result of each check. It never holds comments, plan text, the
// timeline, names of people or the detail text of a check. Anyone who needs those opens the
// change in Jira, where Jira's own permissions apply.
function evidenceDocument(ev, checks, baseUrl) {
  const lines = [
    `${ev.key}: ${ev.summary}`,
    `Status ${ev.status}.`,
    'Checks:',
    ...checks.findings.map((f) => `- ${f.passed ? 'PASS' : f.notVerifiable ? 'NOT VERIFIABLE' : 'EXCEPTION'} ${f.title} (${f.controls.map((c) => c.label).join(', ')})`),
    'Open the change in Jira for the full evidence record.',
  ];
  return baseDocument({
    id: `change-evidence:${ev.key}`,
    displayName: `Change evidence: ${ev.key} ${ev.summary}`,
    url: `${baseUrl}/browse/${ev.key}`,
    createdAt: ev.created,
    text: lines.join('\n'),
    labels: ['change-evidence', ev.key.split('-')[0], checks.exceptionCount ? 'has-exceptions' : 'no-exceptions', ...checks.exceptions.map((f) => f.id)],
    category: 'DOCUMENT',
  });
}

function baseDocument({ id, displayName, url, createdAt, text, labels, category }) {
  const now = new Date();
  return {
    schemaVersion: '2.0',
    id,
    updateSequenceNumber: now.getTime(),
    displayName,
    url,
    createdAt: toIso(createdAt) || now.toISOString(),
    lastUpdatedAt: now.toISOString(),
    // ATLASSIAN_WORKSPACE means "everyone in this site". Keep the content above minimal because of it.
    permissions: [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }],
    'atlassian:document': {
      type: { category },
      content: { mimeType: 'text/plain', text },
      labels: labels.slice(0, 10),
    },
  };
}

async function push(objects, connectionId) {
  let synced = 0;
  const rejected = [];
  for (let i = 0; i < objects.length; i += BATCH) {
    const res = await graph.setObjects({ objects: objects.slice(i, i + BATCH), connectionId });
    if (!res.success) throw new Error(`Teamwork Graph ingestion failed: ${res.error || 'unknown error'}`);
    synced += res.results?.accepted?.length ?? 0;
    for (const r of res.results?.rejected ?? []) rejected.push(`${r.key?.entityId}: ${r.errors?.map((e) => e.message).join('; ')}`);
  }
  if (rejected.length) console.warn(`Teamwork Graph rejected ${rejected.length} object(s): ${rejected.join(' | ')}`);
  return { synced, rejected };
}

let cachedBase = null;
async function siteBaseUrl() {
  if (cachedBase) return cachedBase;
  const res = await jiraClient().requestJira(route`/rest/api/3/serverInfo`);
  const info = res.ok ? await res.json() : {};
  cachedBase = (info.baseUrl || '').replace(/\/$/, '');
  return cachedBase;
}

const toIso = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
