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

// How many times a rate-limited request is tried again, and the longest single wait. The waits
// are kept short because UI resolvers must answer within 25 seconds in total.
const MAX_RETRIES = 3;
const MAX_WAIT_MS = 4000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Returns an object with one method, requestJira, that behaves like api.asUser().requestJira or
// api.asApp().requestJira but retries when Jira answers 429 "Too Many Requests".
//
// Jira rate-limits apps that send many requests at once. A 429 answer is not a failure of the
// request itself: it means "try again shortly", and usually carries a Retry-After header with
// the number of seconds to wait. Without the retry, one 429 in the middle of building a pack
// would fail the whole export.
export function jiraClient() {
  const client = mode === 'app' ? api.asApp() : api.asUser();
  return {
    requestJira: (path, options) => requestWithRetry(client, path, options),
  };
}

async function requestWithRetry(client, path, options) {
  for (let attempt = 0; ; attempt++) {
    const res = await client.requestJira(path, options);
    if (res.status !== 429 || attempt >= MAX_RETRIES) return res;
    await sleep(retryDelayMs(res, attempt));
  }
}

// Wait as long as Jira asks for (Retry-After, in seconds). If the header is missing, back off
// exponentially: 500 ms, 1 s, 2 s. A little random "jitter" is added so parallel requests that
// were limited together do not all retry at the same instant.
function retryDelayMs(res, attempt) {
  const retryAfter = Number(res.headers?.get?.('Retry-After'));
  const base = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt;
  return Math.min(base, MAX_WAIT_MS) + Math.floor(Math.random() * 250);
}
