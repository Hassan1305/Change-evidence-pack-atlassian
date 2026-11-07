import Resolver from '@forge/resolver';
import { fetchChanges } from '../jira/changes';
import { drawSample } from '../sampling';
import { buildEvidence } from '../jira/evidence';

const resolver = new Resolver();

// Full evidence record for one change, used by the issue panel.
resolver.define('getEvidence', async ({ payload, context }) => {
  const issueKey = payload.issueKey || context.extension?.issue?.key;
  if (!issueKey) throw new Error('No issue key in context');
  return buildEvidence(issueKey);
});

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
