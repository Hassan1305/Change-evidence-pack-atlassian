// Reproducible sampling of changes for an audit.
//
// Rule: every change key is hashed together with a seed string using SHA-256. Changes are sorted
// by that hash and the first N are the sample. Anyone with the same population, seed and N gets
// the same sample, so an auditor can re-run the draw and confirm nobody hand-picked the changes.
import { createHash } from 'crypto';

export function drawSample(changes, { sampleSize, seed }) {
  const n = Math.max(0, Math.min(Number(sampleSize) || 0, changes.length));
  const ranked = changes
    .map((c) => ({ ...c, hash: createHash('sha256').update(`${seed}:${c.key}`).digest('hex') }))
    .sort((a, b) => (a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : 0))
    .map((c, idx) => ({ ...c, rank: idx + 1, sampled: idx < n }));

  return {
    sample: ranked.filter((c) => c.sampled),
    ranked,
    rule: describeRule({ population: changes.length, n, seed }),
  };
}

export function describeRule({ population, n, seed }) {
  return (
    `Population: ${population} change(s). Sample: ${n}. ` +
    `Each change key was hashed with SHA-256 together with the seed "${seed}" ` +
    `(input "<seed>:<key>"), changes were sorted by the hash in ascending order, and the first ${n} were selected. ` +
    `Re-running with the same period, seed and sample size reproduces this sample exactly.`
  );
}
