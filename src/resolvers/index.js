import Resolver from '@forge/resolver';
import { fetchChanges } from '../jira/changes';
import { drawSample } from '../sampling';
import { buildEvidence } from '../jira/evidence';
import { runChecks } from '../checks';
import { CONTROLS } from '../controls';

const resolver = new Resolver();

// Full evidence record for one change plus its check results, used by the issue panel.
resolver.define('getEvidence', async ({ payload, context }) => {
  const issueKey = payload.issueKey || context.extension?.issue?.key;
  if (!issueKey) throw new Error('No issue key in context');
  const evidence = await buildEvidence(issueKey);
  return { ...evidence, checks: runChecks(evidence) };
});

// Runs the checks over a list of changes and returns the exceptions list, worst first.
resolver.define('runChecks', async ({ payload }) => {
  const keys = payload.keys || [];
  const results = await mapLimit(keys, 4, async (key) => runChecks(await buildEvidence(key)));
  results.sort((a, b) => b.exceptionCount - a.exceptionCount || a.key.localeCompare(b.key));
  const byCheck = {};
  for (const r of results) for (const f of r.exceptions) byCheck[f.id] = (byCheck[f.id] || 0) + 1;
  return { results, byCheck, controls: CONTROLS, totalExceptions: results.reduce((n, r) => n + r.exceptionCount, 0) };
});

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

// Builds the change population for a period and draws the reproducible sample.
resolver.define('listChanges', async ({ payload, context }) => {
  const projectKey = payload.projectKey || context.extension?.project?.key;
  if (!projectKey) throw new Error('No project key in context');
  const { start, end, sampleSize, seed } = payload;
  if (!start || !end) throw new Error('Start and end dates are required');

  const changes = await fetchChanges({ projectKey, start, end });
  const { sample, ranked, rule } = drawSample(changes, { sampleSize, seed });
  return { projectKey, start, end, population: changes.length, sample, ranked, rule };
});

export const handler = resolver.getDefinitions();
