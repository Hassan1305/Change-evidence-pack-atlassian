// Picks the identity for Jira calls. UI resolvers and agent actions run as the current user, so
// Jira applies that user's permissions. Background jobs (scheduled sweeps, event triggers) have no
// user and run as the app. Each handler sets the mode once at the start of its invocation.
import api from '@forge/api';

let mode = 'user';

export function runAsApp() {
  mode = 'app';
}

export function runAsUser() {
  mode = 'user';
}

export function jiraClient() {
  return mode === 'app' ? api.asApp() : api.asUser();
}
