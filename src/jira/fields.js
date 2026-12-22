// Looks up custom field IDs by name, because IDs such as customfield_10005 differ between sites.
// The result is cached per function invocation container, so repeated calls are cheap.
import { route } from '@forge/api';
import { jiraClient } from './client';

// Field names as created by the JSM "IT service management" template. Some names
// differ between sites, so an entry can be a list: the first name that exists on the site is used.
const FIELD_NAMES = {
  changeType: 'Change type',
  changeRisk: 'Change risk',
  changeReason: 'Change reason',
  actualStart: ['Change start date', 'Actual start'],
  actualEnd: ['Change completion date', 'Actual end'],
  implementationPlan: 'Implementation plan',
  backoutPlan: 'Backout plan',
  testPlan: 'Test plan',
  plannedStart: 'Planned start',
  plannedEnd: 'Planned end',
  changeManagers: 'Change managers',
  cab: 'CAB',
  approvals: 'Approvals',
  requestType: 'Request Type',
};

let cache = null;

export async function getFieldIds() {
  if (cache) return cache;
  const res = await jiraClient().requestJira(route`/rest/api/3/field`);
  if (!res.ok) throw new Error(`Field lookup failed: ${res.status}`);
  const all = await res.json();
  const ids = {};
  for (const [alias, names] of Object.entries(FIELD_NAMES)) {
    // [].concat turns a single name into a one-item list, so both forms are handled the same way.
    const match = [].concat(names).map((name) => all.find((f) => f.name === name)).find(Boolean);
    ids[alias] = match ? match.id : null;
  }
  cache = ids;
  return ids;
}
