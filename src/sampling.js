// Reproducible sampling of changes for an audit.
//
// Rule: every change key is hashed together with a seed string using SHA-256. Changes are sorted
// by that hash and the first N are the sample. Anyone with the same population, seed and N gets
// the same sample, so an auditor can re-run the draw and confirm nobody hand-picked the changes.
//
// The rule text also states the size of the population and a fingerprint (SHA-256) of its keys.
// If a second person re-runs the draw and sees a different fingerprint, they know they were
// looking at a different set of changes (for example because they cannot see some of them), and
// that this, not the draw, is why the sample differs.
import { createHash } from 'crypto';

// Seed used when the caller gives none. It is stated in the rule text like any other seed.
export const DEFAULT_SEED = 'no-seed';

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

// Fingerprint of a population: its keys sorted in plain character order, joined with a newline
// character, then hashed. Sorting first means the order Jira returned them in does not matter.
export function populationHash(changes) {
  return sha256(changes.map((c) => c.key).sort().join('\n'));
}

export function drawSample(changes, { sampleSize, seed } = {}) {
  // Sample size is a whole number between 0 and the population size. "2.9" becomes 2, and
  // anything that is not a number becomes 0, so the rule text always matches what was drawn.
  const requested = Math.floor(Number(sampleSize));
  const n = Math.max(0, Math.min(Number.isFinite(requested) ? requested : 0, changes.length));
  const usedSeed = seed === undefined || seed === null || String(seed) === '' ? DEFAULT_SEED : String(seed);

  const ranked = changes
    .map((c) => ({ ...c, hash: sha256(`${usedSeed}:${c.key}`) }))
    .sort((a, b) => (a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : 0))
    .map((c, idx) => ({ ...c, rank: idx + 1, sampled: idx < n }));

  const fingerprint = populationHash(changes);
  return {
    sample: ranked.filter((c) => c.sampled),
    ranked,
    seed: usedSeed,
    populationHash: fingerprint,
    rule: describeRule({ population: changes.length, n, seed: usedSeed, populationHash: fingerprint }),
  };
}

export function describeRule({ population, n, seed, populationHash: fingerprint }) {
  return (
    `Population: ${population} change(s) raised in the period (days counted in UTC) and visible to the person who ran the draw. ` +
    `Population fingerprint: SHA-256 ${fingerprint} (the change keys sorted in character order, joined with a newline, then hashed). ` +
    `Sample: ${n}. ` +
    `Each change key was hashed with SHA-256 together with the seed "${seed}" ` +
    `(input "<seed>:<key>"), changes were sorted by the hash in ascending order, and the first ${n} were selected. ` +
    `Re-running with the same period, seed and sample size reproduces this sample exactly, as long as the population fingerprint is the same.`
  );
}
