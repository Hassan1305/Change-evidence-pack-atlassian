// Minimal Jira Cloud REST helper for local scripts. Reads JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN
// from the environment (run with `node --env-file=.env ...`). Never logs the token.

const { JIRA_SITE, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
if (!JIRA_SITE || !JIRA_EMAIL || !JIRA_API_TOKEN) {
  console.error('Missing JIRA_SITE, JIRA_EMAIL or JIRA_API_TOKEN. Fill in .env (see .env.example).');
  process.exit(1);
}

const auth = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');

export async function jira(method, path, body, { allow = [] } = {}) {
  const init = {
    method,
    headers: {
      Authorization: auth,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  };
  let res;
  for (let attempt = 1; ; attempt++) {
    try {
      res = await fetch(`https://${JIRA_SITE}${path}`, init);
      if (res.status !== 429 && res.status < 500) break;
    } catch (err) {
      if (attempt >= 4) throw err;
    }
    if (attempt >= 4) break;
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok && !allow.includes(res.status)) {
    throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 500)}`);
  }
  return { status: res.status, data };
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export const site = JIRA_SITE;
