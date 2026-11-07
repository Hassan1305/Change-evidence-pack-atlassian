// Automatic checks that run over one evidence record (see src/jira/evidence.js).
// Each check returns a finding: passed or failed, with a plain-language detail and the controls
// it supports. Findings that fail are the "exceptions" an auditor sees first.
import { controlLabel } from './controls';
import { adfToText } from './adf';

const SCOPE_FIELDS = new Set(['description', 'summary', 'Implementation plan', 'Change type', 'Change risk']);
const CLOSED_WITHOUT_WORK = new Set(['Declined', 'Canceled', 'Cancelled']);

export function runChecks(ev) {
  const notImplemented = CLOSED_WITHOUT_WORK.has(ev.status);
  const approved = ev.approvals.filter((a) => a.decision === 'approved');
  const workStart = findWorkStart(ev);

  const findings = [
    check('no-approval', 'Approval recorded', ['iso27001', 'soc2', 'dora'], () => {
      if (notImplemented) return { passed: true, detail: `Change was ${ev.status.toLowerCase()} and never implemented.` };
      if (approved.length === 0) {
        const override = ev.timeline.find((e) => e.type === 'transition' && /override/i.test(e.detail));
        return {
          passed: false,
          detail: override
            ? `No approved record. Approval was bypassed with "${override.detail}" by ${override.actor} at ${when(override.at)}.`
            : 'No Jira Service Management approval record with decision "approved".',
        };
      }
      return { passed: true, detail: approved.map((a) => `${a.name}: approved by ${who(a)} at ${when(a.completed)}`).join('; ') };
    }),

    check('approval-after-work-started', 'Approval before work started', ['iso27001', 'soc2', 'dora'], () => {
      if (notImplemented || approved.length === 0 || !workStart) return { passed: true, detail: 'Not applicable.' };
      // Jira date-time fields keep minute precision, so an approval and a start in the same
      // minute are treated as "approval first".
      const late = approved.filter((a) => a.completed && new Date(a.completed) - new Date(workStart.at) > 60_000);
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
      const lastApproval = approved.map((a) => a.completed).filter(Boolean).sort().at(-1);
      if (!lastApproval) return { passed: true, detail: 'Not applicable.' };
      const edits = ev.timeline.filter((e) => e.type === 'field-change' && SCOPE_FIELDS.has(e.field) && new Date(e.at) > new Date(lastApproval));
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
      const missing = [!prs.length && 'no pull request or commit', !deploys.length && 'no deployment'].filter(Boolean).join(' and ');
      return { passed: false, detail: `Change is complete but ${missing} is linked to it, so the implemented change cannot be traced to the record.` };
    }),
  ];

  const exceptions = findings.filter((f) => !f.passed);
  return { key: ev.key, summary: ev.summary, status: ev.status, implementer: ev.implementer?.name ?? null, notImplemented, findings, exceptions, exceptionCount: exceptions.length };
}

function check(id, title, controlKeys, fn) {
  const { passed, detail } = fn();
  return { id, title, passed, detail, controls: controlKeys.map((k) => ({ key: k, label: controlLabel(k) })) };
}

// Work is deemed started at the recorded start date, or failing that at the first transition
// into an implementing status.
function findWorkStart(ev) {
  if (ev.actualStart) return { at: ev.actualStart, reason: 'recorded Change start date' };
  const t = ev.timeline.find((e) => e.type === 'transition' && /implementing/i.test(e.to || ''));
  if (t) return { at: t.at, reason: `moved to ${t.to}` };
  return null;
}

const hasText = (doc) => adfToText(doc).trim().length > 0;
const when = (iso) => (iso ? iso.replace('T', ' ').slice(0, 16) : 'unknown time');
const who = (a) => a.approvers.filter((x) => x.decision === 'approved').map((x) => x.name).join(', ') || 'unknown';
