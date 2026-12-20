// Input validation for values that come from the browser, the Rovo agent or an MCP client.
//
// These values end up inside JQL (Jira's query language) and inside REST paths. Checking their
// shape first means a caller cannot smuggle extra JQL in through, say, the project key
// (a so-called injection), and gives the user a clear error message instead of a Jira 400.

// Jira project keys start with a letter and contain only capital letters, digits and underscores.
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,19}$/;
// Issue keys are a project key, a dash and a number, for example CHG-24.
const ISSUE_KEY = /^[A-Z][A-Z0-9_]{1,19}-[0-9]{1,9}$/;
// Calendar dates as YYYY-MM-DD.
const ISO_DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export const isProjectKey = (value) => typeof value === 'string' && PROJECT_KEY.test(value);
export const isIssueKey = (value) => typeof value === 'string' && ISSUE_KEY.test(value);

// Returns the key unchanged when it is a valid project key, otherwise throws.
export function assertProjectKey(value) {
  if (!isProjectKey(value)) throw new Error('Invalid project key. Project keys look like CHG.');
  return value;
}

// Returns the key unchanged when it is a valid issue key, otherwise throws.
export function assertIssueKey(value) {
  if (!isIssueKey(value)) throw new Error('Invalid work item key. Keys look like CHG-24.');
  return value;
}

// Returns the date unchanged when it is a real calendar date written as YYYY-MM-DD.
export function assertIsoDate(value, label = 'Date') {
  if (typeof value !== 'string' || !ISO_DATE.test(value) || Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())) {
    throw new Error(`${label} must be a date written as YYYY-MM-DD.`);
  }
  return value;
}
