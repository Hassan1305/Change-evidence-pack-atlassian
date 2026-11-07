// Seeds the CHG demo project with fake change requests covering every check the app runs.
// All names and systems are fictional. Usage:
//   node --env-file=.env scripts/seed.mjs          # create the demo changes
//   node --env-file=.env scripts/seed.mjs --reset  # delete every CHG issue first
//
// Every approval is answered by the account running the script, because the approvals API
// only accepts decisions from the logged-in user. Implementers vary via the assignee field.
import { jira, site } from './jira.mjs';

const PROJECT = 'CHG';
const CHANGE_TYPE_ID = '10208';
const REQUEST_TYPE_MANAGED_SYSTEM = '336';
const REQUEST_TYPE_SERVER = '335';

const F = {
  requestType: 'customfield_10010',
  changeType: 'customfield_10005',
  changeRisk: 'customfield_10006',
  changeReason: 'customfield_10007',
  actualStart: 'customfield_10008',
  actualEnd: 'customfield_10009',
  implementationPlan: 'customfield_10042',
  backoutPlan: 'customfield_10043',
  testPlan: 'customfield_10044',
  plannedStart: 'customfield_10045',
  plannedEnd: 'customfield_10046',
  changeManagers: 'customfield_10840',
  cab: 'customfield_10841',
};

const PEOPLE = {
  alana: 'Alana Grant',
  mitch: 'Mitch Davis',
  ada: 'Ada Isadora',
  jennifer: 'Jennifer Evans',
  cassi: 'Cassi Owens',
  emma: 'Emma Paris',
  kevin: 'Kevin Campbell',
  max: 'Max Taylor',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const hoursAgo = (h) => new Date(Date.now() - h * 3600_000).toISOString().replace('Z', '+0000');
const hoursAhead = (h) => hoursAgo(-h);

const me = (await jira('GET', '/rest/api/3/myself')).data;
const ids = { me: me.accountId };
for (const [k, name] of Object.entries(PEOPLE)) {
  const u = (await jira('GET', `/rest/api/3/user/search?query=${encodeURIComponent(name)}`)).data.find((x) => x.displayName === name);
  if (!u) throw new Error(`Demo user not found on site: ${name}`);
  ids[k] = u.accountId;
}
const user = (k) => ({ accountId: ids[k] });

if (process.argv.includes('--reset')) {
  const { issues } = (await jira('GET', `/rest/api/3/search/jql?jql=${encodeURIComponent(`project=${PROJECT}`)}&maxResults=100&fields=summary`)).data;
  for (const i of issues) {
    await jira('DELETE', `/rest/api/3/issue/${i.key}?deleteSubtasks=true`);
    console.log(`deleted ${i.key}`);
  }
}

// ---- helpers for one change's life cycle ----------------------------------------------------

async function createChange(c) {
  const fields = {
    project: { key: PROJECT },
    issuetype: { id: CHANGE_TYPE_ID },
    summary: c.summary,
    description: adf(c.description),
    [F.requestType]: c.requestType ?? REQUEST_TYPE_MANAGED_SYSTEM,
    [F.changeType]: { value: c.changeType ?? 'Normal' },
    [F.changeRisk]: { value: c.risk ?? 'Medium' },
    [F.changeReason]: { value: c.reason ?? 'Upgrade' },
    [F.changeManagers]: [user('me')],
    [F.cab]: c.cab ?? [user('me'), user('alana'), user('mitch')],
    assignee: user(c.implementer),
    reporter: user(c.requester),
    [F.plannedStart]: hoursAhead(c.plannedInHours ?? 24),
    [F.plannedEnd]: hoursAhead((c.plannedInHours ?? 24) + 2),
    components: c.components ? c.components.map((name) => ({ name })) : [{ name: 'Financial Services' }],
    labels: c.labels ?? [],
  };
  if (c.implementationPlan) fields[F.implementationPlan] = adf(c.implementationPlan);
  if (c.backoutPlan) fields[F.backoutPlan] = adf(c.backoutPlan);
  if (c.testPlan) fields[F.testPlan] = adf(c.testPlan);
  if (c.actualStart) fields[F.actualStart] = c.actualStart;

  const r = await jira('POST', '/rest/api/3/issue', { fields }, { allow: [400] });
  if (r.status === 400) {
    // Reporter may be rejected on some sites; retry without it.
    delete fields.reporter;
    const r2 = await jira('POST', '/rest/api/3/issue', { fields });
    return r2.data.key;
  }
  return r.data.key;
}

async function waitForPendingApproval(key) {
  for (let i = 0; i < 15; i++) {
    const { values } = (await jira('GET', `/rest/servicedeskapi/request/${key}/approval`)).data;
    const pending = values.find((a) => a.finalDecision === 'pending');
    if (pending) return pending;
    await sleep(2000);
  }
  throw new Error(`${key}: no pending approval appeared`);
}

async function decide(key, decision) {
  const approval = await waitForPendingApproval(key);
  await jira('POST', `/rest/servicedeskapi/request/${key}/approval/${approval.id}`, { decision });
  await sleep(2500);
}

async function transition(key, name) {
  const { transitions } = (await jira('GET', `/rest/api/3/issue/${key}/transitions`)).data;
  const t = transitions.find((x) => x.name === name);
  if (!t) throw new Error(`${key}: transition "${name}" not available (have: ${transitions.map((x) => x.name).join(', ')})`);
  await jira('POST', `/rest/api/3/issue/${key}/transitions`, { transition: { id: t.id } });
  await sleep(1500);
}

async function comment(key, text) {
  await jira('POST', `/rest/api/3/issue/${key}/comment`, { body: adf(text) });
}

async function setFields(key, fields) {
  await jira('PUT', `/rest/api/3/issue/${key}`, { fields });
}

// Full happy path: peer approval, planning, CAB approval, implement, complete.
async function approveBoth(key) {
  await decide(key, 'approve'); // Peer review -> Planning
  await transition(key, 'Ready for CAB approval');
  await decide(key, 'approve'); // CAB -> Awaiting implementation
}

// Fake Bitbucket links so the evidence can show the code change and the deployment.
let linkCounter = 400;
async function linkCodeAndDeployment(key) {
  const n = ++linkCounter;
  const repo = 'https://bitbucket.org/example-payments/platform';
  await jira('POST', `/rest/api/3/issue/${key}/remotelink`, {
    globalId: `demo-pr-${key}`,
    application: { type: 'com.atlassian.bitbucket', name: 'Bitbucket' },
    relationship: 'pull request',
    object: { url: `${repo}/pull-requests/${n}`, title: `Pull request #${n}: ${key} (merged)`, status: { resolved: true } },
  });
  await jira('POST', `/rest/api/3/issue/${key}/remotelink`, {
    globalId: `demo-deploy-${key}`,
    application: { type: 'com.atlassian.bitbucket', name: 'Bitbucket Pipelines' },
    relationship: 'deployment',
    object: { url: `${repo}/deployments/${n + 1000}`, title: `Deployment to production: release ${n + 1000} (successful)`, status: { resolved: true } },
  });
}

async function implement(key, c) {
  await transition(key, 'Start implementation');
  if (c.deployNote) await comment(key, c.deployNote);
  if (c.links !== false) await linkCodeAndDeployment(key);
  if (c.testNote) await comment(key, c.testNote);
  await setFields(key, { [F.actualStart]: c.actualStart ?? hoursAgo(0), [F.actualEnd]: hoursAgo(0) });
  await transition(key, 'Change completed');
}

// ---- scenarios --------------------------------------------------------------------------------

const PLAN = (what) => `1. Announce start in #payments-ops.\n2. ${what}\n3. Run smoke checks.\n4. Announce completion.`;
const BACKOUT = (what) => `Roll back by ${what}. Expected time to restore: 15 minutes. Owner: on-call SRE.`;
const TESTS = (what) => `Verified in staging: ${what}. Evidence: CI run #4821 green, QA sign-off in test notes.`;

const scenarios = [
  {
    id: 'ok-1', mode: 'complete',
    summary: 'Upgrade payment gateway TLS library to 3.2',
    description: 'Upgrade the TLS library used by the payment gateway service to close a published weakness.',
    requester: 'alana', implementer: 'mitch', risk: 'Medium', reason: 'Upgrade',
    components: ['Financial Services'],
    implementationPlan: PLAN('Deploy gateway build 2026.11.3 via blue/green switch.'),
    backoutPlan: BACKOUT('switching traffic back to the previous gateway build'),
    testPlan: TESTS('TLS handshake suite, 3DS flow, refund flow'),
    deployNote: 'Deployed build 2026.11.3 to production. Pull request PAY-412 merged.',
    testNote: 'Post-deploy smoke checks passed: 120/120 synthetic transactions OK.',
  },
  {
    id: 'ok-2', mode: 'complete',
    summary: 'Add composite index on ledger_entries(account_id, posted_at)',
    description: 'Slow statement queries. Add covering index online, no downtime.',
    requester: 'kevin', implementer: 'ada', risk: 'Low', reason: 'Maintenance',
    components: ['Billing Services'],
    implementationPlan: PLAN('Run migration 0412 with CREATE INDEX CONCURRENTLY.'),
    backoutPlan: BACKOUT('dropping the index with DROP INDEX CONCURRENTLY'),
    testPlan: TESTS('query plans on a production-sized snapshot; p95 latency 1.8s to 140ms'),
    deployNote: 'Migration 0412 applied. Pull request LEDG-88 merged.',
    testNote: 'Statement endpoint p95 now 150ms in production.',
  },
  {
    id: 'ok-3', mode: 'complete',
    summary: 'Rotate card vault HSM signing keys',
    description: 'Scheduled annual rotation of the HSM signing key pair used by the card vault.',
    requester: 'alana', implementer: 'jennifer', risk: 'High', reason: 'Maintenance',
    components: ['Financial Services'],
    implementationPlan: PLAN('Generate new key pair in HSM, dual-publish for 24h, retire old key.'),
    backoutPlan: BACKOUT('re-enabling the previous key version, which stays available for 30 days'),
    testPlan: TESTS('tokenise and detokenise test cards with both key versions'),
    deployNote: 'New key version v9 active. Old key v8 retired after 24h overlap.',
    testNote: 'Detokenisation success rate 100% over 24h overlap window.',
  },
  {
    id: 'ok-4', mode: 'complete',
    summary: 'Standard change: raise settlement batch size from 500 to 1000',
    description: 'Pre-approved standard change from the configuration catalogue, entry SC-17.',
    requester: 'emma', implementer: 'emma', changeType: 'Standard', risk: 'Low', reason: 'Other',
    components: ['Billing Services'],
    implementationPlan: PLAN('Set settlement.batch_size=1000 via config service.'),
    backoutPlan: BACKOUT('setting settlement.batch_size back to 500'),
    testPlan: TESTS('settlement dry run with 1000-row batches'),
    deployNote: 'Config applied at 02:00 UTC during the settlement window.',
    testNote: 'Next three settlement runs completed without errors.',
  },
  {
    id: 'no-approval-done', mode: 'override-complete',
    summary: 'Hotfix: stop infinite retry loop in payment webhook consumer',
    description: 'Webhook consumer retried failed messages without backoff and saturated the queue. Emergency fix pushed.',
    requester: 'kevin', implementer: 'kevin', changeType: 'Emergency', risk: 'High', reason: 'Repair',
    components: ['Financial Services'],
    implementationPlan: 'Deploy consumer build with exponential backoff.',
    backoutPlan: BACKOUT('redeploying the previous consumer build'),
    testPlan: 'Replayed 500 failed messages in staging, no loop.',
    deployNote: 'Deployed under emergency override. Pull request PAY-430 merged.',
  },
  {
    id: 'no-approval-open', mode: 'override-in-progress',
    summary: 'Migrate fraud scoring service to new Kubernetes node pool',
    description: 'Move fraud scoring pods to the c7 node pool for better latency.',
    requester: 'max', implementer: 'max', risk: 'Medium', reason: 'Upgrade',
    components: ['Data Center Services'],
    implementationPlan: PLAN('Cordon old pool, roll pods to new pool.'),
    backoutPlan: BACKOUT('uncordoning the old pool and rolling pods back'),
    testPlan: TESTS('latency benchmark on new pool'),
  },
  {
    id: 'self-approved', mode: 'complete',
    summary: 'Enable new 3-D Secure challenge flow for EU cards',
    description: 'Switch EU card traffic to the 3DS 2.2 challenge flow.',
    requester: 'me', implementer: 'me', risk: 'High', reason: 'New functionality',
    cab: [user('me')],
    components: ['Financial Services'],
    implementationPlan: PLAN('Flip feature flag threeds_v22_eu to 100%.'),
    backoutPlan: BACKOUT('flipping threeds_v22_eu back to 0%'),
    testPlan: TESTS('3DS challenge and frictionless flows on EU test cards'),
    deployNote: 'Flag at 100%. Pull request PAY-401 merged.',
    testNote: 'Authorisation rate unchanged at 94.1% after 2h.',
  },
  {
    id: 'no-rollback', mode: 'complete',
    summary: 'Upgrade reconciliation service to Java 21',
    description: 'Runtime upgrade for the nightly reconciliation service.',
    requester: 'jennifer', implementer: 'jennifer', risk: 'Medium', reason: 'Upgrade',
    components: ['Billing Services'],
    implementationPlan: PLAN('Deploy recon-service image tagged java21.'),
    testPlan: TESTS('full reconciliation run on last month data, zero diffs'),
    deployNote: 'Deployed image recon-service:java21. Pull request RECON-55 merged.',
    testNote: 'Nightly run completed in 41 minutes, previously 58.',
  },
  {
    id: 'no-testing', mode: 'complete', links: false,
    summary: 'Change chargeback alert threshold from 0.9% to 0.75%',
    description: 'Tighten the chargeback ratio alert to match the new scheme threshold.',
    requester: 'cassi', implementer: 'cassi', risk: 'Low', reason: 'Other',
    components: ['Analytics and Reporting Service'],
    implementationPlan: PLAN('Update alert rule chargeback_ratio_high in monitoring.'),
    backoutPlan: BACKOUT('restoring the 0.9% threshold'),
    deployNote: 'Alert rule updated.',
  },
  {
    id: 'stale-approval', mode: 'scope-change',
    summary: 'Add Apple Pay to the hosted checkout page',
    description: 'Enable Apple Pay button on hosted checkout for merchants in the pilot group.',
    requester: 'alana', implementer: 'alana', risk: 'Medium', reason: 'New functionality',
    components: ['Webstore Purchasing Services'],
    implementationPlan: PLAN('Enable Apple Pay for the 12 pilot merchants.'),
    backoutPlan: BACKOUT('disabling the Apple Pay wallet option'),
    testPlan: TESTS('Apple Pay sandbox purchases on Safari and iOS'),
    deployNote: 'Deployed. Pull request CHK-210 merged.',
    testNote: 'Pilot merchants reporting successful wallet payments.',
    scopeChange: {
      description: 'Enable Apple Pay AND Google Pay buttons on hosted checkout for ALL merchants, not only the pilot group.',
      [F.implementationPlan]: PLAN('Enable Apple Pay and Google Pay for all 2,300 merchants.'),
    },
  },
  {
    id: 'approval-after-start', mode: 'complete',
    summary: 'Patch settlement file transfer host for OpenSSH advisory',
    description: 'Apply vendor patch to the SFTP host that exchanges settlement files with the acquirer.',
    requester: 'mitch', implementer: 'kevin', risk: 'Medium', reason: 'Repair',
    requestType: REQUEST_TYPE_SERVER,
    components: ['Data Center Services'],
    implementationPlan: PLAN('Apply patch, restart sshd, confirm acquirer connection.'),
    backoutPlan: BACKOUT('restoring the pre-patch snapshot'),
    testPlan: TESTS('sftp login and file exchange with acquirer test endpoint'),
    actualStart: hoursAgo(30),
    deployNote: 'Patch applied. Work had already started before approval was recorded.',
    testNote: 'Acquirer file exchange confirmed on next cycle.',
  },
  {
    id: 'declined', mode: 'declined',
    summary: 'Disable rate limiting on public payments API',
    description: 'Request to switch off rate limiting for a large merchant during their sale.',
    requester: 'max', implementer: 'max', risk: 'Critical', reason: 'Other',
    components: ['Public Website'],
    implementationPlan: 'Set rate_limit.enabled=false.',
    backoutPlan: BACKOUT('re-enabling rate limiting'),
    testPlan: 'None planned.',
  },
];

// ---- run --------------------------------------------------------------------------------------

const results = [];
for (const c of scenarios) {
  const key = await createChange(c);
  process.stdout.write(`${key} ${c.id} ... `);
  switch (c.mode) {
    case 'complete':
      await approveBoth(key);
      await implement(key, c);
      break;
    case 'override-complete':
      await transition(key, 'Emergency override');
      await implement(key, c);
      break;
    case 'override-in-progress':
      await transition(key, 'Emergency override');
      await transition(key, 'Start implementation');
      await setFields(key, { [F.actualStart]: hoursAgo(2) });
      break;
    case 'scope-change':
      await approveBoth(key);
      await sleep(2000);
      await setFields(key, { description: adf(c.scopeChange.description), [F.implementationPlan]: adf(c.scopeChange[F.implementationPlan]) });
      await comment(key, 'Scope expanded after CAB approval: now all merchants and Google Pay too.');
      await implement(key, c);
      break;
    case 'declined':
      await decide(key, 'decline');
      break;
  }
  const status = (await jira('GET', `/rest/api/3/issue/${key}?fields=status`)).data.fields.status.name;
  console.log(status);
  results.push({ key, id: c.id, status });
}

console.log(`\nSeeded ${results.length} changes in https://${site}/jira/servicedesk/projects/${PROJECT}/issues`);
