// Adds the site's sample users to the CHG "Service Desk Team" role so they can be assignees.
// Usage: node --env-file=.env scripts/add-demo-agents.mjs
import { jira } from './jira.mjs';

const NAMES = ['Alana Grant', 'Mitch Davis', 'Ada Isadora', 'Jennifer Evans', 'Cassi Owens', 'Emma Paris', 'Kevin Campbell', 'Max Taylor', 'Ryan Lee'];

const roles = (await jira('GET', '/rest/api/3/project/CHG/role')).data;
const roleId = roles['Service Desk Team'].split('/').pop();

const ids = [];
for (const name of NAMES) {
  const u = (await jira('GET', `/rest/api/3/user/search?query=${encodeURIComponent(name)}`)).data.find((x) => x.displayName === name);
  if (!u) throw new Error(`User not found: ${name}`);
  ids.push(u.accountId);
}

const r = await jira('POST', `/rest/api/3/project/CHG/role/${roleId}`, { user: ids }, { allow: [400] });
console.log(r.status === 400 ? `Role add returned 400 (probably already members): ${JSON.stringify(r.data).slice(0, 200)}` : 'Added to Service Desk Team.');

const assignable = (await jira('GET', '/rest/api/3/user/assignable/search?project=CHG&maxResults=50')).data;
console.log('Assignable in CHG:', assignable.map((u) => u.displayName).join(', '));
