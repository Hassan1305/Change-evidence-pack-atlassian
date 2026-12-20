import React, { useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  DatePicker,
  DynamicTable,
  Em,
  Heading,
  Inline,
  Label,
  Link,
  Lozenge,
  SectionMessage,
  Select,
  Stack,
  Strong,
  Text,
  Textfield,
  useProductContext,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const STANDARDS = [
  { label: 'ISO 27001:2022 (A.8.32 Change management)', value: 'iso27001' },
  { label: 'SOC 2 (CC8.1 Change management)', value: 'soc2' },
  { label: 'DORA (ICT change management)', value: 'dora' },
];

// Default audit period: the current calendar quarter.
function currentQuarter() {
  const now = new Date();
  const q = Math.floor(now.getUTCMonth() / 3);
  const start = new Date(Date.UTC(now.getUTCFullYear(), q * 3, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), q * 3 + 3, 0));
  return { start: iso(start), end: iso(end), label: `Q${q + 1}-${now.getUTCFullYear()}` };
}
const iso = (d) => d.toISOString().slice(0, 10);
const fmt = (s) => (s ? s.slice(0, 10) : '');

const statusAppearance = (category) =>
  category === 'done' ? 'success' : category === 'indeterminate' ? 'inprogress' : 'default';

const App = () => {
  const context = useProductContext();
  const projectKey = context?.extension?.project?.key;
  const quarter = currentQuarter();
  const [form, setForm] = useState({
    start: quarter.start,
    end: quarter.end,
    standard: STANDARDS[0],
    sampleSize: '5',
    seed: quarter.label,
  });
  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }));
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = {
        projectKey,
        start: form.start,
        end: form.end,
        standard: form.standard?.value,
        sampleSize: Number(form.sampleSize),
        seed: form.seed,
      };
      const data = await invoke('listChanges', payload);
      // drawId changes on every build, so the results section starts fresh each time (and
      // re-runs the automatic checks on the new sample) instead of showing the previous draw's findings.
      setResult({ ...data, params: payload, drawId: Date.now() });
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  if (!context) return <Text>Loading...</Text>;
  const ready = form.start && form.end && form.standard && Number(form.sampleSize) > 0 && form.seed;

  return (
    <Stack space="space.300">
      <Text>
        Pick an audit period and a standard. The app lists every change raised in the period and draws a sample by a
        stated, reproducible rule.
      </Text>

      <Inline space="space.200" shouldWrap alignBlock="end">
        <Stack>
          <Label labelFor="start">Period start</Label>
          <DatePicker id="start" value={form.start} onChange={set('start')} />
        </Stack>
        <Stack>
          <Label labelFor="end">Period end</Label>
          <DatePicker id="end" value={form.end} onChange={set('end')} />
        </Stack>
        <Stack>
          <Label labelFor="standard">Standard</Label>
          <Select id="standard" options={STANDARDS} value={form.standard} onChange={set('standard')} />
        </Stack>
        <Stack>
          <Label labelFor="sampleSize">Sample size</Label>
          <Textfield id="sampleSize" type="number" value={form.sampleSize} onChange={(e) => set('sampleSize')(e.target.value)} />
        </Stack>
        <Stack>
          <Label labelFor="seed">Sample seed</Label>
          <Textfield id="seed" value={form.seed} onChange={(e) => set('seed')(e.target.value)} />
        </Stack>
        <Button appearance="primary" onClick={run} isDisabled={loading || !ready}>
          {loading ? 'Building change list...' : 'Build change list'}
        </Button>
      </Inline>

      {error && (
        <SectionMessage appearance="error" title="Could not build the change list">
          <Text>{error}</Text>
        </SectionMessage>
      )}

      {result && <Results result={result} />}

      <Reminders />
    </Stack>
  );
};

const Results = ({ result }) => {
  const head = {
    cells: [
      { key: 'rank', content: 'Rank', width: 6 },
      { key: 'key', content: 'Change', width: 10 },
      { key: 'summary', content: 'Summary' },
      { key: 'type', content: 'Type', width: 10 },
      { key: 'risk', content: 'Risk', width: 8 },
      { key: 'status', content: 'Status', width: 14 },
      { key: 'implementer', content: 'Implementer', width: 14 },
      { key: 'created', content: 'Raised', width: 10 },
    ],
  };
  const rowsFor = (list) =>
    list.map((c) => ({
      key: c.key,
      cells: [
        { key: 'rank', content: c.rank },
        { key: 'key', content: <Link href={`/browse/${c.key}`}>{c.key}</Link> },
        { key: 'summary', content: c.summary },
        { key: 'type', content: c.changeType },
        { key: 'risk', content: c.risk },
        { key: 'status', content: <Lozenge appearance={statusAppearance(c.statusCategory)}>{c.status}</Lozenge> },
        { key: 'implementer', content: c.implementer },
        { key: 'created', content: fmt(c.created) },
      ],
    }));

  return (
    <Stack space="space.300">
      <SectionMessage appearance="information" title={`${result.sample.length} of ${result.population} changes sampled`}>
        <Text>{result.rule}</Text>
      </SectionMessage>

      {/* Summary row and exceptions come first: that is what an auditor reads before anything else. */}
      <Exceptions key={result.drawId} sample={result.sample} population={result.ranked} />

      <Heading as="h3">Sampled changes</Heading>
      <DynamicTable head={head} rows={rowsFor(result.sample)} emptyView={<Text>No changes in this period.</Text>} />

      <Export params={result.params} sampleCount={result.sample.length} />

      <Heading as="h3">Full population, in draw order</Heading>
      <DynamicTable head={head} rows={rowsFor(result.ranked)} rowsPerPage={20} emptyView={<Text>No changes in this period.</Text>} />
    </Stack>
  );
};

// Runs the automatic checks over the sample (or the whole population) and shows the exceptions
// list first, the way an auditor wants to read it.
const Exceptions = ({ sample, population }) => {
  const [scope, setScope] = useState(null);
  const [checks, setChecks] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const run = (which) => async () => {
    const keys = (which === 'sample' ? sample : population).map((c) => c.key);
    setScope(which);
    setLoading(true);
    setError(null);
    try {
      setChecks(await invoke('runChecks', { keys }));
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  // Check the sample as soon as it is drawn, so the auditor sees exceptions without another click.
  // The ref stops a second run when React's StrictMode replays effects during development.
  const autoRan = useRef(false);
  useEffect(() => {
    if (autoRan.current || sample.length === 0) return;
    autoRan.current = true;
    run('sample')();
  }, []);

  // Counts for the summary row. Exception, "to check" and clean counts describe whichever set was
  // checked last (the sample, or every change in the period), which the row says in its caption.
  const results = checks?.results || [];
  const checkedLabel = scope === 'all' ? `all ${population.length} changes` : `the ${sample.length} sampled changes`;
  const tiles = [
    { label: 'Changes in period', value: population.length },
    { label: 'Sampled', value: sample.length },
    { label: 'Exceptions', value: checks ? checks.totalExceptions : null },
    { label: 'To check by hand', value: checks ? checks.totalUnverifiable : null },
    { label: 'Clean changes', value: checks ? results.filter((r) => r.exceptionCount === 0 && r.unverifiableCount === 0).length : null },
  ];

  const head = {
    cells: [
      { key: 'key', content: 'Change', width: 10 },
      { key: 'summary', content: 'Summary', width: 30 },
      { key: 'count', content: 'Exceptions', width: 8 },
      { key: 'detail', content: 'What is wrong and which control it affects' },
    ],
  };
  // A change gets a row when it has an exception or a finding that needs a manual check.
  // The count column shows the two separately: red for exceptions, yellow for "check by hand".
  const rows = (checks?.results || [])
    .filter((r) => r.exceptionCount > 0 || r.unverifiableCount > 0)
    .map((r) => ({
      key: r.key,
      cells: [
        { key: 'key', content: <Link href={`/browse/${r.key}`}>{r.key}</Link> },
        { key: 'summary', content: r.summary },
        {
          key: 'count',
          content: (
            <Inline space="space.050">
              {r.exceptionCount > 0 && <Lozenge appearance="removed">{r.exceptionCount}</Lozenge>}
              {r.unverifiableCount > 0 && <Lozenge appearance="moved">{`${r.unverifiableCount} to check`}</Lozenge>}
            </Inline>
          ),
        },
        {
          key: 'detail',
          content: (
            <Stack space="space.050">
              {r.exceptions.map((f) => (
                <Text key={f.id}>
                  <Strong>{f.title}</Strong> ({f.controls.map((c) => c.label).join(', ')}): {f.detail}
                </Text>
              ))}
              {r.unverifiable.map((f) => (
                <Text key={f.id}>
                  <Em>{f.title}</Em> ({f.controls.map((c) => c.label).join(', ')}): {f.detail}
                </Text>
              ))}
            </Stack>
          ),
        },
      ],
    }));

  // "Clean" means nothing failed and nothing is waiting for a manual check.
  const clean = (checks?.results || []).filter((r) => r.exceptionCount === 0 && r.unverifiableCount === 0).map((r) => r.key);
  const unverifiableSummary = Object.entries(checks?.unverifiableByCheck || {})
    .map(([id, n]) => `${id.replace(/-/g, ' ')}: ${n}`)
    .join('; ');

  return (
    <Stack space="space.200">
      <Inline space="space.150" shouldWrap>
        {tiles.map((t) => (
          <Box key={t.label} xcss={tileStyle}>
            <Stack space="space.050">
              {/* A dash stands in for a count that is still being worked out. */}
              <Heading as="h2">{t.value === null ? (loading ? '...' : '-') : String(t.value)}</Heading>
              <Text>{t.label}</Text>
            </Stack>
          </Box>
        ))}
      </Inline>
      <Text>
        {loading
          ? `Checking ${checkedLabel}...`
          : checks
          ? `Exception, manual-check and clean counts cover ${checkedLabel}.`
          : 'Run the checks to fill in the exception counts.'}
      </Text>
      <Heading as="h3">Exceptions</Heading>
      <Inline space="space.100">
        <Button onClick={run('sample')} isDisabled={loading || sample.length === 0}>
          {loading && scope === 'sample' ? 'Checking sample...' : `Run checks on sample (${sample.length})`}
        </Button>
        <Button onClick={run('all')} isDisabled={loading || population.length === 0}>
          {loading && scope === 'all' ? 'Checking all...' : `Run checks on all (${population.length})`}
        </Button>
      </Inline>
      {error && (
        <SectionMessage appearance="error" title="Checks failed">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {checks && (
        <Stack space="space.200">
          <SectionMessage
            appearance={checks.totalExceptions === 0 ? 'success' : 'warning'}
            title={`${checks.totalExceptions} exception(s) across ${checks.results.length} change(s) checked`}
          >
            <Text>
              {Object.entries(checks.byCheck).length === 0 && checks.totalUnverifiable > 0
                ? 'No exceptions found. Some findings could not be verified and are listed for a manual check.'
                : Object.entries(checks.byCheck).length === 0
                ? 'Every change checked passed all seven checks: approval record, approval before work, separate approver, current approval, test plan, rollback plan, and linked code change and deployment once complete.'
                : Object.entries(checks.byCheck).map(([id, n]) => `${id.replace(/-/g, ' ')}: ${n}`).join('; ')}
            </Text>
          </SectionMessage>
          {checks.totalUnverifiable > 0 && (
            <SectionMessage appearance="information" title={`${checks.totalUnverifiable} finding(s) need a manual check`}>
              <Text>
                The app could not read the data these checks need, so they are not counted as exceptions. Check them by hand:{' '}
                {unverifiableSummary}.
              </Text>
            </SectionMessage>
          )}
          {checks.truncated && (
            <SectionMessage appearance="warning" title="Not every change was checked">
              <Text>{checks.truncated}</Text>
            </SectionMessage>
          )}
          {rows.length > 0 && <DynamicTable head={head} rows={rows} />}
          {clean.length > 0 && <Text>No exceptions: {clean.join(', ')}.</Text>}
        </Stack>
      )}
    </Stack>
  );
};

// One tile in the summary row: a soft grey card with a large number and a short label.
// xcss only accepts Atlassian design tokens, so the tiles follow the site's light or dark theme.
const tileStyle = xcss({
  backgroundColor: 'color.background.neutral',
  borderRadius: 'border.radius.200',
  paddingBlock: 'space.150',
  paddingInline: 'space.200',
});

// Builds the PDF pack and attaches it to an "Evidence pack" issue in the project.
const Export = ({ params, sampleCount }) => {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState(null);

  const run = async () => {
    setLoading(true);
    setError(null);
    setDone(null);
    try {
      setDone(await invoke('exportPack', params));
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack space="space.200">
      <Heading as="h3">Export the pack</Heading>
      <Text>
        Builds one PDF with the plain-language summary and exceptions first, the control mapping, then one section per
        sampled change. The PDF is attached to a new "Evidence pack" work item in this project so it stays with the audit trail.
      </Text>
      <Inline>
        <Button appearance="primary" onClick={run} isDisabled={loading || sampleCount === 0}>
          {loading ? 'Building pack...' : `Export pack (${sampleCount} changes)`}
        </Button>
      </Inline>
      {error && (
        <SectionMessage appearance="error" title="Export failed">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {done && (
        <SectionMessage appearance="success" title={`Pack attached to ${done.issueKey}`}>
          <Text>
            {done.fileName} ({Math.round(done.size / 1024)} KB), {done.sample.length} changes, {done.totalExceptions} exception(s).{' '}
            <Link href={`/browse/${done.issueKey}`}>Open {done.issueKey}</Link>
            {done.attachmentUrl ? <> or <Link href={done.attachmentUrl}>download the PDF</Link>.</> : '.'}
          </Text>
        </SectionMessage>
      )}
    </Stack>
  );
};

// Continuous collection: nag owners now instead of waiting for the daily sweep. The sweep runs
// on a queue, so the page polls for the stored result.
const Reminders = () => {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);

  const run = async () => {
    setLoading(true);
    setError(null);
    setSummary(null);
    try {
      // No project key is sent: the backend takes the project from the Forge context, which the
      // browser cannot alter, and checks that this user may comment there before it queues the sweep.
      const { queuedAt } = await invoke('remindOwners');
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const last = await invoke('getLastSweep');
        if (last && last.queuedAt === queuedAt && last.status !== 'queued') {
          if (last.status === 'failed') throw new Error(last.error || 'Sweep failed');
          setSummary(last.summary);
          return;
        }
      }
      throw new Error('The sweep is still running. Check back in a minute.');
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const graphLine = (g) => {
    if (!g) return '';
    if (g.error) return ` Teamwork Graph: ${g.error}`;
    if (g.reason) return ` Teamwork Graph: ${g.reason}.`;
    return ` Teamwork Graph: ${g.synced} evidence document(s) synced${g.rejected?.length ? `, ${g.rejected.length} rejected` : ''}.`;
  };

  return (
    <Stack space="space.200">
      <Heading as="h3">Continuous collection</Heading>
      <Text>
        Every day, and whenever a change is updated, the app checks open and recently completed changes, comments on
        each one that is missing evidence (mentioning the owner, what to fix and which control it affects), and
        publishes a short entry for each change (key, summary, status and check results) to the Teamwork Graph so
        Rovo can find it. Those entries are visible to everyone in the site. One reminder per missing item per week.
      </Text>
      <Inline>
        <Button onClick={run} isDisabled={loading}>
          {loading ? 'Sweeping changes...' : 'Remind owners now'}
        </Button>
      </Inline>
      {error && (
        <SectionMessage appearance="error" title="Reminders failed">
          <Text>{error}</Text>
        </SectionMessage>
      )}
      {summary && (
        <SectionMessage appearance={summary.reminded.length ? 'warning' : 'success'} title={`${summary.checked} change(s) checked, ${summary.reminded.length} reminded`}>
          <Text>
            {summary.reminded.length
              ? summary.reminded.map((r) => `${r.key}: ${r.checks.map((c) => c.replace(/-/g, ' ')).join(', ')}`).join('; ')
              : 'Nothing missing, or every missing item was already reminded this week.'}
            {graphLine(summary.graph)}
            {summary.failed?.length ? ` Could not check: ${summary.failed.map((f) => f.key).join(', ')}.` : ''}
            {summary.truncated ? ` ${summary.truncated}` : ''}
          </Text>
        </SectionMessage>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
