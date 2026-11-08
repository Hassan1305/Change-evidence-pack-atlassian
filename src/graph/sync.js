// Teamwork Graph connector: pushes each change's evidence record, and each exported pack, into
// the graph as documents so Rovo search and chat can find "evidence for CHG-24" anywhere in the
// site. The connection id arrives through onConnectionChange when an admin connects the app
// (Connected apps > app > Connections > Connect) and is kept in Forge storage.
import { graph } from '@forge/teamwork-graph';
import { kvs } from '@forge/kvs';
import { route } from '@forge/api';
import { jiraClient } from '../jira/client';
import { adfToText } from '../adf';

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
    `Generated ${meta.generatedAt} by ${meta.generatedBy}. File ${fileName} attached to ${issueKey}.`,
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
    category: 'pdf',
  });
  return push([doc], connection.connectionId);
}

function evidenceDocument(ev, checks, baseUrl) {
  const who = (list) => (list && list.length ? list.map((p) => p.name).join(', ') : 'none');
  const lines = [
    `${ev.key}: ${ev.summary}`,
    `Status ${ev.status}. Type ${ev.changeType || 'n/a'}. Risk ${ev.risk || 'n/a'}.`,
    `Requested by ${ev.requester?.name || 'unknown'} on ${when(ev.created)}.`,
    `Implemented by ${ev.implementer?.name || 'unassigned'}${ev.actualStart ? `, started ${when(ev.actualStart)}` : ''}${ev.actualEnd ? `, finished ${when(ev.actualEnd)}` : ''}.`,
    `Change managers: ${who(ev.changeManagers)}. CAB: ${who(ev.cab)}.`,
    'Approvals:',
    ...(ev.approvals.length
      ? ev.approvals.map((a) => `- ${a.name}: ${a.decision} by ${a.approvers.filter((x) => x.decision !== 'pending').map((x) => x.name).join(', ') || 'nobody yet'}, requested ${when(a.requested)}, decided ${when(a.completed) || 'not yet'}`)
      : ['- none recorded']),
    'Checks:',
    ...checks.findings.map((f) => `- ${f.passed ? 'PASS' : 'EXCEPTION'} ${f.title} (${f.controls.map((c) => c.label).join(', ')}): ${f.detail}`),
    'Linked code and deployments:',
    ...(ev.links.length ? ev.links.map((l) => `- ${l.kind}: ${l.title} ${l.url}`) : ['- none']),
    'Order of events:',
    ...ev.timeline.map((e) => `- ${when(e.at)} ${e.type}: ${e.detail}${e.actor ? ` (${e.actor})` : ''}`),
    `Implementation plan: ${adfToText(ev.plans.implementation).trim() || 'not recorded'}`,
    `Test plan: ${adfToText(ev.plans.test).trim() || 'not recorded'}`,
    `Rollback plan: ${adfToText(ev.plans.backout).trim() || 'not recorded'}`,
  ];
  return baseDocument({
    id: `change-evidence:${ev.key}`,
    displayName: `Change evidence: ${ev.key} ${ev.summary}`,
    url: `${baseUrl}/browse/${ev.key}`,
    createdAt: ev.created,
    text: lines.join('\n'),
    labels: ['change-evidence', ev.key.split('-')[0], checks.exceptionCount ? 'has-exceptions' : 'no-exceptions', ...checks.exceptions.map((f) => f.id)],
    category: 'document',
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

const when = (iso) => (iso ? iso.replace('T', ' ').slice(0, 16) : '');
const toIso = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
