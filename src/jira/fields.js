// Looks up custom field IDs by name, because IDs such as customfield_10005 differ between sites.
// The result is cached per function invocation container, so repeated calls are cheap.
import { route } from '@forge/api';
import { jiraClient } from './client';

// Field names as created by the JSM "IT service management" template.
const FIELD_NAMES = {
  changeType: 'Change type',
  changeRisk: 'Change risk',
  changeReason: 'Change reason',
  actualStart: 'Change start date',
  actualEnd: 'Change completion date',
  implementationPlan: 'Implementation plan',
  backoutPlan: 'Backout plan',
  testPlan: 'Test plan',
  plannedStart: 'Planned start',
  plannedEnd: 'Planned end',
  changeManagers: 'Change managers',
  cab: 'CAB',
  requestType: 'Request Type',
};

let cache = null;

export async function getFieldIds() {
  if (cache) return cache;
  const res = await jiraClient().requestJira(route`/rest/api/3/field`);
  if (!res.ok) throw new Error(`Field lookup failed: ${res.status}`);
  const all = await res.json();
  const ids = {};
  for (const [alias, name] of Object.entries(FIELD_NAMES)) {
    const match = all.find((f) => f.name === name);
    ids[alias] = match ? match.id : null;
  }
  cache = ids;
  return ids;
}
