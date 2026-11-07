// Creates the demo IT service management project that holds the fake change tickets.
// Usage: node --env-file=.env scripts/create-project.mjs
import { jira, site } from './jira.mjs';

const KEY = 'CHG';
const NAME = 'Payments Platform Changes';

const existing = await jira('GET', `/rest/api/3/project/${KEY}`, null, { allow: [404] });
if (existing.status === 200) {
  console.log(`Project ${KEY} already exists (id ${existing.data.id}). Nothing to do.`);
  process.exit(0);
}

const me = (await jira('GET', '/rest/api/3/myself')).data;

const { data } = await jira('POST', '/rest/api/3/project', {
  key: KEY,
  name: NAME,
  description: 'Demo project with fake change requests for Change Evidence Pack. No real data.',
  leadAccountId: me.accountId,
  projectTypeKey: 'service_desk',
  projectTemplateKey: 'com.atlassian.servicedesk:itil-v2-service-desk-project',
  assigneeType: 'UNASSIGNED',
});

console.log(`Created ${KEY} (id ${data.id}): https://${site}/jira/servicedesk/projects/${KEY}`);
