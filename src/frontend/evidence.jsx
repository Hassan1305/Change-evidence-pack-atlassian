import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  AdfRenderer,
  DynamicTable,
  Em,
  Heading,
  Link,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// The backend converts every timestamp to UTC (see src/time.js), so cutting the ISO string to the
// minute and adding the label is enough here, for example "2026-10-25 00:30 UTC".
const when = (iso) => (iso ? `${iso.replace('T', ' ').slice(0, 16)} UTC` : '');
const names = (list) => (list && list.length ? list.map((p) => p.name).join(', ') : 'none');

const decisionAppearance = { approved: 'success', declined: 'removed', pending: 'inprogress' };
const eventAppearance = (type) =>
  type.startsWith('approval-approved') ? 'success'
    : type.startsWith('approval-declined') ? 'removed'
      : type === 'transition' ? 'inprogress'
        : type === 'field-change' ? 'moved'
          : type === 'work-started' || type === 'work-finished' ? 'new'
            : 'default';

const App = () => {
  const context = useProductContext();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!context) return;
    invoke('getEvidence', { issueKey: context.extension?.issue?.key })
      .then(setData)
      .catch((e) => setError(e.message || String(e)));
  }, [context]);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load evidence">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!data) return <Spinner label="Collecting evidence" />;

  return (
    <Stack space="space.300">
      <Inline space="space.100" shouldWrap>
        <Lozenge appearance="inprogress">{data.changeType || 'Change'}</Lozenge>
        <Lozenge appearance={data.risk === 'High' || data.risk === 'Critical' ? 'removed' : 'default'}>Risk: {data.risk || 'n/a'}</Lozenge>
        <Lozenge appearance={data.statusCategory === 'done' ? 'success' : 'default'}>{data.status}</Lozenge>
      </Inline>

      <Checks checks={data.checks} />
      <People data={data} />
      <Approvals approvals={data.approvals} />
      <Timeline events={data.timeline} />
      <Links links={data.links} unavailable={data.linksUnavailable} />
      <Plans plans={data.plans} />
    </Stack>
  );
};

const Checks = ({ checks }) => {
  if (!checks) return null;
  const failed = checks.findings.filter((f) => !f.passed);
  const passed = checks.findings.filter((f) => f.passed);
  return (
    <Stack space="space.100">
      <Heading as="h4">Automatic checks</Heading>
      {failed.length === 0 ? (
        <SectionMessage appearance="success" title="No exceptions">
          <Text>All {checks.findings.length} checks passed.</Text>
        </SectionMessage>
      ) : (
        failed.map((f) => (
          <SectionMessage
            key={f.id}
            appearance={f.notVerifiable ? 'warning' : 'error'}
            title={`${f.notVerifiable ? 'Not verifiable' : 'Exception'}: ${f.title.toLowerCase()} (${f.controls.map((c) => c.label).join(', ')})`}
          >
            <Text>{f.detail}</Text>
          </SectionMessage>
        ))
      )}
      {failed.length > 0 && passed.length > 0 && (
        <Text>
          Passed: {passed.map((f) => f.title).join('; ')}.
        </Text>
      )}
    </Stack>
  );
};

const People = ({ data }) => (
  <Stack space="space.100">
    <Heading as="h4">Who did what</Heading>
    <Text><Strong>Requested by:</Strong> {data.requester?.name || 'unknown'} on {when(data.created)}</Text>
    <Text><Strong>Approvers on record:</Strong> change managers {names(data.changeManagers)}; CAB {names(data.cab)}</Text>
    <Text><Strong>Implemented by:</Strong> {data.implementer?.name || 'unassigned'}{data.actualStart ? `, started ${when(data.actualStart)}` : ''}{data.actualEnd ? `, finished ${when(data.actualEnd)}` : ''}</Text>
    <Text><Strong>Planned window:</Strong> {data.plannedStart ? `${when(data.plannedStart)} to ${when(data.plannedEnd)}` : 'not recorded'}</Text>
  </Stack>
);

const Approvals = ({ approvals }) => {
  const head = {
    cells: [
      { key: 'step', content: 'Approval step' },
      { key: 'approver', content: 'Approver' },
      { key: 'decision', content: 'Decision' },
      { key: 'requested', content: 'Requested' },
      { key: 'completed', content: 'Decided' },
    ],
  };
  const rows = approvals.map((a) => ({
    key: a.id,
    cells: [
      { key: 'step', content: a.name },
      { key: 'approver', content: a.approvers.filter((x) => x.decision !== 'pending').map((x) => x.name).join(', ') || a.approvers.map((x) => x.name).join(', ') || 'none' },
      { key: 'decision', content: <Lozenge appearance={decisionAppearance[a.decision] || 'default'}>{a.decision}</Lozenge> },
      { key: 'requested', content: when(a.requested) },
      { key: 'completed', content: when(a.completed) || 'not yet' },
    ],
  }));
  return (
    <Stack space="space.100">
      <Heading as="h4">Approvals (structured records)</Heading>
      {approvals.length === 0 ? (
        <SectionMessage appearance="warning" title="No approval record">
          <Text>This change has no Jira Service Management approval record.</Text>
        </SectionMessage>
      ) : (
        <DynamicTable head={head} rows={rows} />
      )}
    </Stack>
  );
};

const Timeline = ({ events }) => {
  const head = {
    cells: [
      { key: 'at', content: 'When', width: 16 },
      { key: 'type', content: 'Event', width: 18 },
      { key: 'actor', content: 'By', width: 18 },
      { key: 'detail', content: 'Detail' },
    ],
  };
  const rows = events.map((e, i) => ({
    key: `${i}-${e.at}`,
    cells: [
      { key: 'at', content: when(e.at) },
      { key: 'type', content: <Lozenge appearance={eventAppearance(e.type)}>{e.type.replace(/-/g, ' ')}</Lozenge> },
      { key: 'actor', content: e.actor || 'system' },
      { key: 'detail', content: e.detail },
    ],
  }));
  return (
    <Stack space="space.100">
      <Heading as="h4">Order of events</Heading>
      <DynamicTable head={head} rows={rows} />
    </Stack>
  );
};

const Links = ({ links, unavailable }) => (
  <Stack space="space.100">
    <Heading as="h4">Linked code change and deployment</Heading>
    {unavailable && unavailable.length > 0 && (
      <SectionMessage appearance="warning" title="Some link sources could not be read">
        <Text>{unavailable.map((u) => `${u.source} (${u.reason})`).join('; ')}. Links may exist that are not shown here.</Text>
      </SectionMessage>
    )}
    {!links || links.length === 0 ? (
      <SectionMessage appearance="warning" title="No pull request or deployment linked">
        <Text>Nothing in the development panel or the remote links of this change.</Text>
      </SectionMessage>
    ) : (
      links.map((l, i) => (
        <Text key={`${l.url}-${i}`}>
          <Lozenge appearance={l.kind === 'deployment' ? 'success' : 'inprogress'}>{l.kind.replace('-', ' ')}</Lozenge>{' '}
          <Link href={l.url}>{l.title}</Link> <Em>via {l.source}</Em>
        </Text>
      ))
    )}
  </Stack>
);

const Plans = ({ plans }) => (
  <Stack space="space.200">
    <Plan title="Implementation plan" doc={plans.implementation} />
    <Plan title="Test plan" doc={plans.test} />
    <Plan title="Rollback (backout) plan" doc={plans.backout} />
  </Stack>
);

const Plan = ({ title, doc }) => (
  <Stack space="space.050">
    <Heading as="h4">{title}</Heading>
    {doc ? (
      <AdfRenderer document={doc} />
    ) : (
      <SectionMessage appearance="warning" title={`${title} not recorded`}>
        <Text>The field is empty on this change.</Text>
      </SectionMessage>
    )}
  </Stack>
);

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
