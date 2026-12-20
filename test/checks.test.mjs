// Unit tests for src/checks.js. Run with `npm test` (Node's built-in test runner, no extra packages).
// Each test builds a small evidence record with only the fields the checks read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runChecks } from '../src/checks.js';

const ALICE = { accountId: 'a1', name: 'Alice Approver' };
const IVAN = { accountId: 'i1', name: 'Ivan Implementer' };
// A filled-in rich text field, in Atlassian Document Format.
const doc = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

// One approval record, shaped like the ones src/jira/evidence.js builds.
const approval = (name, decision, completed, approver = ALICE) => ({
  id: `${name}-${completed}`,
  name,
  decision,
  requested: '2026-10-01T08:00:00.000Z',
  completed,
  approvers: [{ ...approver, decision }],
});

// A clean, completed change. Tests override the parts they care about.
const evidence = (overrides = {}) => ({
  key: 'CHG-1',
  summary: 'Rotate payment gateway certificate',
  status: 'Completed',
  statusCategory: 'done',
  implementer: IVAN,
  actualStart: '2026-10-02T10:00:00.000Z',
  approvals: [approval('CAB', 'approved', '2026-10-01T09:00:00.000Z')],
  plans: { implementation: doc('Steps'), test: doc('Tested in staging'), backout: doc('Re-install old certificate') },
  links: [
    { kind: 'pull-request', title: 'PR 1' },
    { kind: 'deployment', title: 'Deploy 1' },
  ],
  linksUnavailable: [],
  timeline: [],
  ...overrides,
});

const finding = (result, id) => result.findings.find((f) => f.id === id);

test('a clean change passes all seven checks', () => {
  const result = runChecks(evidence());
  assert.equal(result.findings.length, 7);
  assert.equal(result.exceptionCount, 0);
});

test('no approval record fails "Approval recorded"', () => {
  const result = runChecks(evidence({ approvals: [] }));
  assert.equal(finding(result, 'no-approval').passed, false);
});

test('an approved step does not hide a declined step', () => {
  const result = runChecks(
    evidence({ approvals: [approval('Peer review', 'approved', '2026-10-01T09:00:00.000Z'), approval('CAB', 'declined', '2026-10-01T11:00:00.000Z')] }),
  );
  const f = finding(result, 'no-approval');
  assert.equal(f.passed, false);
  assert.match(f.detail, /CAB was declined by Alice Approver/);
});

test('a declined step that was approved later is not an exception', () => {
  const result = runChecks(
    evidence({ approvals: [approval('CAB', 'declined', '2026-10-01T08:30:00.000Z'), approval('CAB', 'approved', '2026-10-01T09:00:00.000Z')] }),
  );
  assert.equal(finding(result, 'no-approval').passed, true);
});

test('a pending step fails once work has started', () => {
  const result = runChecks(evidence({ approvals: [approval('Peer review', 'approved', '2026-10-01T09:00:00.000Z'), approval('CAB', 'pending', null)] }));
  const f = finding(result, 'no-approval');
  assert.equal(f.passed, false);
  assert.match(f.detail, /CAB was still waiting/);
});

test('a pending step is fine while work has not started', () => {
  const result = runChecks(
    evidence({
      status: 'Awaiting CAB approval',
      statusCategory: 'indeterminate',
      actualStart: null,
      approvals: [approval('Peer review', 'approved', '2026-10-01T09:00:00.000Z'), approval('CAB', 'pending', null)],
    }),
  );
  assert.equal(finding(result, 'no-approval').passed, true);
});

test('declined and cancelled changes pass every check', () => {
  const result = runChecks(evidence({ status: 'Declined', approvals: [approval('CAB', 'declined', '2026-10-01T09:00:00.000Z')], plans: {}, links: [] }));
  assert.equal(result.notImplemented, true);
  assert.equal(result.exceptionCount, 0);
});

test('approval within 60 seconds after the start is tolerated, later is not', () => {
  const within = runChecks(evidence({ approvals: [approval('CAB', 'approved', '2026-10-02T10:00:59.000Z')] }));
  assert.equal(finding(within, 'approval-after-work-started').passed, true);
  const late = runChecks(evidence({ approvals: [approval('CAB', 'approved', '2026-10-02T10:01:01.000Z')] }));
  assert.equal(finding(late, 'approval-after-work-started').passed, false);
});

test('work start falls back to the first move into an implementing status', () => {
  const result = runChecks(
    evidence({
      actualStart: null,
      approvals: [approval('CAB', 'approved', '2026-10-02T12:00:00.000Z')],
      timeline: [{ type: 'transition', at: '2026-10-02T10:00:00.000Z', detail: 'Planning → Implementing', to: 'Implementing' }],
    }),
  );
  assert.equal(finding(result, 'approval-after-work-started').passed, false);
});

test('the implementer approving their own change is an exception', () => {
  const result = runChecks(evidence({ approvals: [approval('CAB', 'approved', '2026-10-01T09:00:00.000Z', IVAN)] }));
  assert.equal(finding(result, 'approver-is-implementer').passed, false);
});

test('a scope edit after the last approval makes the approval stale', () => {
  const edit = { type: 'field-change', field: 'description', actor: 'Ivan Implementer', at: '2026-10-01T09:30:00.000Z' };
  assert.equal(finding(runChecks(evidence({ timeline: [edit] })), 'stale-approval').passed, false);
  // An edit to a field that is not part of the scope does not count.
  assert.equal(finding(runChecks(evidence({ timeline: [{ ...edit, field: 'assignee' }] })), 'stale-approval').passed, true);
});

test('the last approval is found by instant, not by text order, across a daylight saving change', () => {
  // On 25 October 2026 clocks in Central Europe go back from +02:00 to +01:00.
  // "02:30+0200" is 00:30 UTC and "02:10+0100" is 01:10 UTC, so the second one is LATER even
  // though its text sorts EARLIER. The edit at 00:50 UTC is therefore before the last approval.
  const result = runChecks(
    evidence({
      actualStart: '2026-10-26T10:00:00.000Z',
      approvals: [approval('Peer review', 'approved', '2026-10-25T02:30:00+0200'), approval('CAB', 'approved', '2026-10-25T02:10:00+0100')],
      timeline: [{ type: 'field-change', field: 'description', actor: 'Ivan Implementer', at: '2026-10-25T00:50:00.000Z' }],
    }),
  );
  assert.equal(finding(result, 'stale-approval').passed, true);
});

test('times in details are printed in UTC and labelled', () => {
  const result = runChecks(evidence({ approvals: [approval('CAB', 'approved', '2026-10-01T11:00:00+0200')] }));
  assert.match(finding(result, 'no-approval').detail, /2026-10-01 09:00 UTC/);
});

test('an empty rich text document counts as no test plan', () => {
  const empty = { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [] }] };
  const result = runChecks(evidence({ plans: { implementation: doc('Steps'), test: empty, backout: null } }));
  assert.equal(finding(result, 'no-test-plan').passed, false);
  assert.equal(finding(result, 'no-rollback-plan').passed, false);
});

test('missing links on a completed change are an exception, but not on an open one', () => {
  const done = runChecks(evidence({ links: [{ kind: 'pull-request', title: 'PR 1' }] }));
  assert.equal(finding(done, 'no-linked-change').passed, false);
  assert.equal(finding(done, 'no-linked-change').notVerifiable, false);
  assert.match(finding(done, 'no-linked-change').detail, /no deployment/);
  const open = runChecks(evidence({ links: [], statusCategory: 'indeterminate', status: 'Implementing' }));
  assert.equal(finding(open, 'no-linked-change').passed, true);
});

test('missing links are "not verifiable" when the source could not be read', () => {
  const unavailable = [{ kind: 'deployment', source: 'deployments in the development panel', reason: 'HTTP 403' }];
  const result = runChecks(evidence({ links: [{ kind: 'pull-request', title: 'PR 1' }], linksUnavailable: unavailable }));
  const f = finding(result, 'no-linked-change');
  assert.equal(f.passed, false);
  assert.equal(f.notVerifiable, true);
  assert.match(f.detail, /Not verifiable/);
  // It is listed for a manual check, not counted as an exception.
  assert.equal(result.exceptionCount, 0);
  assert.equal(result.unverifiableCount, 1);
  assert.equal(result.unverifiable[0].id, 'no-linked-change');
  // An unreadable source does not matter when the links were found elsewhere.
  assert.equal(finding(runChecks(evidence({ linksUnavailable: unavailable })), 'no-linked-change').passed, true);
});
