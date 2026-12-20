// Renders the auditor-ready evidence pack as a PDF with pdf-lib (pure JavaScript, no browser).
// Order of the document: cover and plain-language summary, exceptions list, control mapping,
// then one section per sampled change with people, approvals, order of events and plans.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { CONTROLS } from '../controls';
import { adfToText, hasText } from '../adf';
import { utcLabel } from '../time';

const PAGE = { w: 595.28, h: 841.89, margin: 48 }; // A4 portrait
const COLOR = { text: rgb(0.1, 0.1, 0.12), muted: rgb(0.4, 0.42, 0.46), red: rgb(0.75, 0.1, 0.1), green: rgb(0.1, 0.5, 0.2), amber: rgb(0.7, 0.42, 0.0), rule: rgb(0.8, 0.8, 0.82) };

export async function renderPack({ meta, population, sample, checks, evidence }) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Change evidence pack ${meta.projectKey} ${meta.start} to ${meta.end}`);
  doc.setAuthor('Change Evidence Pack for Jira');
  const fonts = { regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold) };
  const w = new Writer(doc, fonts);

  // 1. Cover and summary
  w.h1('Change evidence pack');
  w.kv('Project', `${meta.projectName || meta.projectKey} (${meta.projectKey})`);
  w.kv('Audit period', `${meta.start} to ${meta.end}`);
  w.kv('Standard', meta.standardLabel);
  w.kv('Generated', `${meta.generatedAt} by ${meta.generatedBy}`);
  w.kv('Population', `${population.length} change request(s) raised in the period (days counted in UTC)`);
  // The fingerprint lets a second person confirm they are looking at the same set of changes.
  w.kv('Population fingerprint', `SHA-256 ${meta.populationHash || 'not available'}`);
  w.kv('Times', 'All times in this pack are UTC');
  w.kv('Sample', `${sample.length} change(s): ${sample.map((c) => c.key).join(', ')}`);
  w.gap(6);
  w.h2('How the sample was drawn');
  w.p(meta.rule);
  w.gap(6);
  w.h2('Summary in plain language');
  w.p(summaryText(sample, checks));

  // 2. Exceptions first
  w.h2('Exceptions');
  // A change is listed here if it has a real exception or a finding the app could not verify.
  // Exceptions print in red; "not verifiable" findings print in amber so a reader can tell a
  // seen gap from data the app could not reach.
  const flagged = checks.results.filter((r) => r.exceptionCount > 0 || r.unverifiableCount > 0);
  if (flagged.length === 0) {
    w.p('No exceptions. Every sampled change passed all checks.', { color: COLOR.green });
  } else {
    for (const r of flagged) {
      w.h3(`${r.key}  ${r.summary}`);
      for (const f of r.exceptions) {
        w.bullet(`${f.title} (${f.controls.map((c) => c.label).join(', ')}): ${f.detail}`, { color: COLOR.red });
      }
      for (const f of r.unverifiable) {
        w.bullet(`NOT VERIFIABLE  ${f.title} (${f.controls.map((c) => c.label).join(', ')}): ${f.detail}`, { color: COLOR.amber });
      }
      w.gap(4);
    }
  }
  const clean = checks.results.filter((r) => r.exceptionCount === 0 && r.unverifiableCount === 0).map((r) => r.key);
  if (clean.length) w.p(`No exceptions: ${clean.join(', ')}.`, { color: COLOR.green });

  // 3. Control mapping
  w.newPage();
  w.h1('Checks and the controls they support');
  w.p('Each automatic check is labelled with the control it gives evidence for. Control wording is quoted from the source named; where the standard is not freely available the wording comes from a reputable secondary source.');
  for (const key of ['iso27001', 'soc2', 'dora', 'doraRts']) {
    const c = CONTROLS[key];
    w.h3(`${c.standard}, ${c.id} ${c.title}`);
    w.p(`"${c.text}"`, { italic: true });
    w.p(`Source: ${c.source}. ${c.url}`, { color: COLOR.muted, size: 8 });
  }
  w.gap(6);
  w.h2('The checks');
  for (const f of checks.results[0]?.findings || []) {
    w.bullet(`${f.title}: ${f.controls.map((c) => c.label).join(', ')}`);
  }

  // 4. One section per sampled change
  for (const ev of evidence) {
    const result = checks.results.find((r) => r.key === ev.key);
    w.newPage();
    w.h1(`${ev.key}  ${ev.summary}`);
    w.kv('Status', `${ev.status}   Type: ${ev.changeType || 'n/a'}   Risk: ${ev.risk || 'n/a'}   Reason: ${ev.reason || 'n/a'}`);
    w.kv('Requested by', `${ev.requester?.name || 'unknown'} on ${when(ev.created)}`);
    w.kv('Approvers on record', `change managers: ${names(ev.changeManagers)}; CAB: ${names(ev.cab)}`);
    w.kv('Implemented by', `${ev.implementer?.name || 'unassigned'}${ev.actualStart ? `, started ${when(ev.actualStart)}` : ''}${ev.actualEnd ? `, finished ${when(ev.actualEnd)}` : ''}`);
    w.kv('Planned window', ev.plannedStart ? `${when(ev.plannedStart)} to ${when(ev.plannedEnd)}` : 'not recorded');
    w.kv('Linked code change and deployment', ev.links?.length ? ev.links.map((l) => `${l.kind.replace('-', ' ')}: ${l.title} ${l.url}`).join('; ') : 'none recorded on the change');
    // Say so when a source could not be read, so "none recorded" is not taken as proof.
    if (ev.linksUnavailable?.length) w.kv('Link sources that could not be read', ev.linksUnavailable.map((u) => `${u.source} (${u.reason})`).join('; '));

    w.h2('Check results');
    for (const f of result?.findings || []) {
      w.bullet(`${f.passed ? 'PASS' : f.notVerifiable ? 'NOT VERIFIABLE' : 'EXCEPTION'}  ${f.title} (${f.controls.map((c) => c.label).join(', ')}): ${f.detail}`, { color: f.passed ? COLOR.green : f.notVerifiable ? COLOR.amber : COLOR.red });
    }

    w.h2('Approvals (structured records)');
    if (ev.approvals.length === 0) w.p('No approval record exists for this change.', { color: COLOR.red });
    for (const a of ev.approvals) {
      const who = a.approvers.filter((x) => x.decision !== 'pending').map((x) => x.name).join(', ') || a.approvers.map((x) => x.name).join(', ') || 'nobody';
      w.bullet(`${a.name}: ${a.decision.toUpperCase()} by ${who}. Requested ${when(a.requested)}, decided ${when(a.completed) || 'not yet'}.`);
    }

    w.h2('Order of events');
    for (const e of ev.timeline) {
      w.line(`${when(e.at)}  ${pad(e.type.replace(/-/g, ' '), 20)} ${e.actor || 'system'}: ${e.detail}`, { size: 8 });
    }

    w.h2('Implementation plan');
    w.p(hasText(ev.plans.implementation) ? adfToText(ev.plans.implementation) : 'Not recorded.', { color: hasText(ev.plans.implementation) ? COLOR.text : COLOR.red });
    w.h2('Test plan');
    w.p(hasText(ev.plans.test) ? adfToText(ev.plans.test) : 'Not recorded.', { color: hasText(ev.plans.test) ? COLOR.text : COLOR.red });
    w.h2('Rollback (backout) plan');
    w.p(hasText(ev.plans.backout) ? adfToText(ev.plans.backout) : 'Not recorded.', { color: hasText(ev.plans.backout) ? COLOR.text : COLOR.red });
  }

  w.finish(meta);
  return doc.save();
}

function summaryText(sample, checks) {
  const n = checks.results.length;
  const flagged = checks.results.filter((r) => r.exceptionCount > 0).length;
  const parts = Object.entries(checks.byCheck).map(([id, count]) => `${count} with ${labelFor(id)}`);
  // Findings the app could not verify are reported in their own sentence, never as exceptions.
  const toCheck = checks.results.filter((r) => r.unverifiableCount > 0).length;
  const manual = toCheck
    ? ` ${toCheck} change(s) also have a finding the app could not verify, because it could not read the data needed; these are marked NOT VERIFIABLE below and need a manual check.`
    : '';
  if (n === 0) return 'No changes were sampled, so no checks were run.';
  if (flagged === 0 && toCheck === 0) return `All ${n} sampled changes passed all seven checks: an approval record, approval before work started, an approver who is not the implementer, an approval that still covers the change as implemented, a test plan, a rollback plan, and a linked code change and deployment once complete. Changes that were declined or cancelled count as passed because they were never implemented.`;
  if (flagged === 0) return `No sampled change has an exception.${manual}`;
  return `${flagged} of ${n} sampled changes have at least one exception: ${parts.join('; ')}. Each exception is listed below with the change it affects, what is missing, and the control it relates to.${manual}`;
}

const labelFor = (id) =>
  ({
    'no-approval': 'no approval record',
    'approval-after-work-started': 'approval recorded after work started',
    'approver-is-implementer': 'the same person approving and implementing',
    'stale-approval': 'scope changed after approval',
    'no-test-plan': 'no testing recorded',
    'no-rollback-plan': 'no rollback plan',
    'no-linked-change': 'no linked code change or deployment',
  })[id] || id;

// Every time in the PDF is printed in UTC and labelled, for example "2026-10-25 00:30 UTC".
const when = (iso) => utcLabel(iso);
const names = (list) => (list && list.length ? list.map((p) => p.name).join(', ') : 'none');
const pad = (s, n) => (s.length >= n ? s : s + ' '.repeat(n - s.length));

// Minimal flowing-text writer: wraps lines, breaks pages, numbers pages.
class Writer {
  constructor(doc, fonts) {
    this.doc = doc;
    this.fonts = fonts;
    this.pages = [];
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([PAGE.w, PAGE.h]);
    this.pages.push(this.page);
    this.y = PAGE.h - PAGE.margin;
  }
  ensure(h) {
    if (this.y - h < PAGE.margin + 20) this.newPage();
  }
  gap(h) {
    this.y -= h;
  }
  text(str, { size = 10, bold = false, color = COLOR.text, indent = 0, lineGap = 3 } = {}) {
    const font = bold ? this.fonts.bold : this.fonts.regular;
    const maxWidth = PAGE.w - 2 * PAGE.margin - indent;
    for (const paragraph of sanitize(String(str)).split('\n')) {
      const lines = wrap(paragraph, font, size, maxWidth);
      for (const line of lines) {
        this.ensure(size + lineGap);
        this.page.drawText(line, { x: PAGE.margin + indent, y: this.y - size, size, font, color });
        this.y -= size + lineGap;
      }
    }
  }
  h1(s) { this.gap(4); this.text(s, { size: 18, bold: true }); this.rule(); this.gap(6); }
  h2(s) { this.gap(8); this.text(s, { size: 13, bold: true }); this.gap(2); }
  h3(s) { this.gap(4); this.text(s, { size: 11, bold: true }); }
  p(s, opts = {}) { this.text(s, { size: 10, ...opts }); this.gap(3); }
  line(s, opts = {}) { this.text(s, { size: 9, lineGap: 2, ...opts }); }
  bullet(s, opts = {}) { this.text(`•  ${s}`, { size: 10, indent: 8, ...opts }); this.gap(2); }
  kv(k, v) {
    this.text(`${k}: ${v}`, { size: 10 });
    this.gap(1);
  }
  rule() {
    this.page.drawLine({ start: { x: PAGE.margin, y: this.y }, end: { x: PAGE.w - PAGE.margin, y: this.y }, thickness: 0.5, color: COLOR.rule });
    this.y -= 4;
  }
  finish(meta) {
    const total = this.pages.length;
    this.pages.forEach((page, i) => {
      page.drawText(`Change evidence pack  ${meta.projectKey}  ${meta.start} to ${meta.end}    page ${i + 1} of ${total}`, {
        x: PAGE.margin, y: PAGE.margin - 20, size: 8, font: this.fonts.regular, color: COLOR.muted,
      });
    });
  }
}

function wrap(text, font, size, maxWidth) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = font.widthOfTextAtSize(word, size) <= maxWidth ? word : hardBreak(word, font, size, maxWidth, lines);
    }
  }
  if (line) lines.push(line);
  return lines;
}

function hardBreak(word, font, size, maxWidth, lines) {
  let chunk = '';
  for (const ch of word) {
    if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
      lines.push(chunk);
      chunk = ch;
    } else chunk += ch;
  }
  return chunk;
}

// Standard PDF fonts only cover WinAnsi (roughly Western European letters); pdf-lib throws on
// anything else. Known limit: characters outside that set, for example in Polish, Cyrillic or
// Chinese names, are printed as "?". Fixing this needs a Unicode font file bundled with the app.
// Tabs become spaces so indented plan text does not turn into question marks.
function sanitize(s) {
  return s.replace(/→/g, '->').replace(/\r/g, '').replace(/\t/g, ' ').replace(/[^\n\x20-\x7E -ÿ–—‘’“”•…]/g, '?');
}
