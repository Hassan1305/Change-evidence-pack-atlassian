// Automatic checks that run over one evidence record (see src/jira/evidence.js).
// Each check returns a finding: passed or failed, with a plain-language detail and the controls
// it supports. Findings that fail are the "exceptions" an auditor sees first.
//
// The imports below carry the ".js" ending on purpose. Forge's bundler does not need it, but
// plain Node does, and the unit tests in test/ load this file directly with Node.
import { controlLabel } from './controls.js';
import { hasText } from './adf.js';
import { toMs, utcLabel } from './time.js';

const SCOPE_FIELDS = new Set(['description', 'summary', 'Implementation plan', 'Change type', 'Change risk']);
const CLOSED_WITHOUT_WORK = new Set(['Declined', 'Canceled', 'Cancelled']);

// An approval and a work start less than this far apart are treated as "approval first",
// because Jira date-time fields only keep minute precision.
const TOLERANCE_MS = 60_000;

export function runChecks(ev) {
  const notImplemented = CLOSED_WITHOUT_WORK.has(ev.status);
  const workStart = findWorkStart(ev);

  // A Jira Service Management change can have several approval steps (for example Peer review,
  // then CAB), and each step produces its own approval record with a final decision of
  // "approved", "declined" or "pending". One approved step is not enough if another step said no
  // or has not answered yet, so the records are split three ways.
  const approved = ev.approvals.filter((a) => a.decision === 'approved');
  const pending = ev.approvals.filter((a) => a.decision !== 'approved' && a.decision !== 'declined');
  // A declined record stops counting once the same step was approved later. That is the normal
  // "declined, reworked, sent back, approved" route and is not an exception.
  const declined = ev.approvals.filter(
    (a) => a.decision === 'declined' && !approved.some((ok) => ok.name === a.name && toMs(ok.completed) > toMs(a.completed)),
  );

  const findings = [
    check('no-approval', 'Approval recorded', ['iso27001', 'soc2', 'dora'], () => {
      if (notImplemented) return { passed: true, detail: `Change was ${ev.status.toLowerCase()} and never implemented.` };
      if (declined.length > 0) {
        return {
          passed: false,
          detail: `${declined.map((a) => `${a.name} was declined by ${who(a, 'declined')} at ${when(a.completed)}`).join('; ')}, and that step was not approved afterwards, yet the change was not closed as declined.`,
        };
      }
      if (approved.length === 0) {
        const override = ev.timeline.find((e) => e.type === 'transition' && /override/i.test(e.detail));
        return {
          passed: false,
          detail: override
            ? `No approved record. Approval was bypassed with "${override.detail}" by ${override.actor} at ${when(override.at)}.`
            : 'No Jira Service Management approval record with decision "approved".',
        };
      }
      const approvedText = approved.map((a) => `${a.name}: approved by ${who(a, 'approved')} at ${when(a.completed)}`).join('; ');
      if (pending.length > 0 && workStart) {
        return {
          passed: false,
          detail: `Work started at ${when(workStart.at)} (${workStart.reason}) while ${pending.map((a) => a.name).join(' and ')} was still waiting for a decision. Already approved: ${approvedText}.`,
        };
      }
      // A step can still be waiting as long as nobody has started work: the change is simply
      // part-way through its approvals.
      const waiting = pending.length > 0 ? ` Still waiting for a decision, work not started: ${pending.map((a) => a.name).join(', ')}.` : '';
      return { passed: true, detail: `${approvedText}.${waiting}` };
    }),

    check('approval-after-work-started', 'Approval before work started', ['iso27001', 'soc2', 'dora'], () => {
      if (notImplemented || approved.length === 0 || !workStart) return { passed: true, detail: 'Not applicable.' };
      // Jira date-time fields keep minute precision, so an approval and a start in the same
      // minute are treated as "approval first".
      const late = approved.filter((a) => a.completed && toMs(a.completed) - toMs(workStart.at) > TOLERANCE_MS);
      if (late.length === 0) return { passed: true, detail: `All approvals completed before work started at ${when(workStart.at)} (${workStart.reason}).` };
      return {
        passed: false,
        detail: `Work started at ${when(workStart.at)} (${workStart.reason}) but ${late.map((a) => `${a.name} was approved at ${when(a.completed)}`).join(' and ')}.`,
      };
    }),

    check('approver-is-implementer', 'Approver is not the implementer', ['iso27001', 'soc2', 'dora'], () => {
      if (notImplemented || approved.length === 0) return { passed: true, detail: 'Not applicable.' };
      const impl = ev.implementer;
      if (!impl) return { passed: true, detail: 'No implementer assigned.' };
      const self = approved.filter((a) => a.approvers.some((x) => x.decision === 'approved' && x.accountId === impl.accountId));
      if (self.length === 0) return { passed: true, detail: `Approvers differ from implementer ${impl.name}.` };
      return { passed: false, detail: `${impl.name} implemented the change and also approved it (${self.map((a) => a.name).join(', ')}). No segregation of duties.` };
    }),

    check('stale-approval', 'Approval still valid after scope changes', ['iso27001', 'soc2', 'dora'], () => {
      if (notImplemented || approved.length === 0) return { passed: true, detail: 'Not applicable.' };
      // Find the latest approval by comparing real instants, not text. Sorting the timestamp
      // strings would go wrong when two of them carry different time zone offsets, which happens
      // across a daylight saving change.
      const lastApproval = approved
        .map((a) => a.completed)
        .filter((t) => !Number.isNaN(toMs(t)))
        .sort((a, b) => toMs(a) - toMs(b))
        .at(-1);
      if (!lastApproval) return { passed: true, detail: 'Not applicable.' };
      const edits = ev.timeline.filter((e) => e.type === 'field-change' && SCOPE_FIELDS.has(e.field) && toMs(e.at) > toMs(lastApproval));
      if (edits.length === 0) return { passed: true, detail: 'No scope fields changed after the last approval.' };
      return {
        passed: false,
        detail: `After the last approval at ${when(lastApproval)}, ${edits.map((e) => `${e.field} was changed by ${e.actor} at ${when(e.at)}`).join('; ')}. The approval no longer covers the change as implemented.`,
      };
    }),

    check('no-test-plan', 'Testing recorded', ['iso27001', 'soc2', 'dora'], () => {
      if (notImplemented) return { passed: true, detail: 'Not applicable.' };
      if (hasText(ev.plans.test)) return { passed: true, detail: 'Test plan field is filled in.' };
      return { passed: false, detail: 'Test plan field is empty. No testing evidence recorded on the change.' };
    }),

    check('no-rollback-plan', 'Rollback plan recorded', ['iso27001', 'soc2', 'doraRts'], () => {
      if (notImplemented) return { passed: true, detail: 'Not applicable.' };
      if (hasText(ev.plans.backout)) return { passed: true, detail: 'Backout plan field is filled in.' };
      return { passed: false, detail: 'Backout plan field is empty. No rollback or fall-back procedure recorded.' };
    }),

    check('no-linked-change', 'Code change and deployment linked', ['iso27001', 'soc2', 'dora'], () => {
      if (notImplemented || ev.statusCategory !== 'done') return { passed: true, detail: 'Not applicable until the change is complete.' };
      const links = ev.links || [];
      const prs = links.filter((l) => l.kind === 'pull-request');
      const deploys = links.filter((l) => l.kind === 'deployment');
      if (prs.length && deploys.length) return { passed: true, detail: `${prs.length} pull request(s) and ${deploys.length} deployment(s) linked.` };
      // Before saying "nothing is linked", make sure we could actually look. If a source that
      // could have held the missing link was unreadable, the honest answer is "not verifiable".
      const unread = (ev.linksUnavailable || []).filter(
        (u) => u.kind === 'any' || (u.kind === 'pull-request' && !prs.length) || (u.kind === 'deployment' && !deploys.length),
      );
      const missingWhat = [!prs.length && 'a pull request or commit', !deploys.length && 'a deployment'].filter(Boolean).join(' and ');
      if (unread.length > 0) {
        return {
          passed: false,
          notVerifiable: true,
          detail: `Not verifiable: the app could not read ${unread.map((u) => `${u.source} (${u.reason})`).join(' or ')}, so it cannot tell whether ${missingWhat} is linked to this completed change. Check the change by hand.`,
        };
      }
      const missing = [!prs.length && 'no pull request or commit', !deploys.length && 'no deployment'].filter(Boolean).join(' and ');
      return { passed: false, detail: `Change is complete but ${missing} is linked to it, so the implemented change cannot be traced to the record.` };
    }),
  ];

  // Failed findings are split in two. An "exception" is a real gap the app could see. A
  // "not verifiable" finding means the app could not read the data it needed, so a person has to
  // check by hand. They are counted and listed apart so the exception total is never inflated by
  // data the app simply could not reach.
  const exceptions = findings.filter((f) => !f.passed && !f.notVerifiable);
  const unverifiable = findings.filter((f) => !f.passed && f.notVerifiable);
  return {
    key: ev.key,
    summary: ev.summary,
    status: ev.status,
    implementer: ev.implementer?.name ?? null,
    notImplemented,
    findings,
    exceptions,
    exceptionCount: exceptions.length,
    unverifiable,
    unverifiableCount: unverifiable.length,
  };
}

// Runs one check and adds its id, title and control labels. "notVerifiable" is true when the
// check failed only because the app could not read the data it needs (see no-linked-change).
function check(id, title, controlKeys, fn) {
  const { passed, detail, notVerifiable = false } = fn();
  return { id, title, passed, notVerifiable, detail, controls: controlKeys.map((k) => ({ key: k, label: controlLabel(k) })) };
}

// Work is deemed started at the recorded start date, or failing that at the first transition
// into an implementing status.
function findWorkStart(ev) {
  if (ev.actualStart) return { at: ev.actualStart, reason: 'recorded Change start date' };
  const t = ev.timeline.find((e) => e.type === 'transition' && /implementing/i.test(e.to || ''));
  if (t) return { at: t.at, reason: `moved to ${t.to}` };
  return null;
}

// Times are always printed in UTC and say so, for example "2026-10-25 00:30 UTC".
const when = (iso) => utcLabel(iso) || 'unknown time';
// Names of the people on an approval record who gave the stated decision.
const who = (a, decision) => a.approvers.filter((x) => x.decision === decision).map((x) => x.name).join(', ') || 'unknown';
