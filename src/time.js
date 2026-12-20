// Time helpers shared by the backend.
//
// Why this file exists: Jira returns timestamps with the time zone offset of whoever is calling
// (for example "2026-10-25T02:30:00.000+0200"), and Jira Service Management writes the offset
// without a colon. If we compared or printed those strings as they are, two timestamps with
// different offsets could be ordered wrongly, and a reader could not tell which zone a time is
// in. So every timestamp is converted to UTC once, when the evidence record is built, and every
// time printed for an auditor is labelled "UTC".

// Milliseconds since 1970 for any timestamp Jira gives us, or NaN when it cannot be read.
export function toMs(value) {
  if (!value) return NaN;
  return new Date(value).getTime();
}

// Converts a Jira timestamp to a UTC ISO string such as "2026-10-25T00:30:00.000Z".
// Returns null for empty or unreadable input, so callers can keep using "value ?? null".
export function toUtcIso(value) {
  const ms = toMs(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

// Human-readable UTC time to the minute, for example "2026-10-25 00:30 UTC".
// Returns an empty string when there is no time, so `utcLabel(x) || 'not yet'` works.
export function utcLabel(value) {
  const iso = toUtcIso(value);
  return iso ? `${iso.replace('T', ' ').slice(0, 16)} UTC` : '';
}
