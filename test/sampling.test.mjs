// Unit tests for src/sampling.js. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { drawSample, populationHash, DEFAULT_SEED } from '../src/sampling.js';

const population = Array.from({ length: 12 }, (_, i) => ({ key: `CHG-${i + 18}`, summary: `Change ${i + 18}` }));
const keys = (list) => list.map((c) => c.key);

test('the same population, seed and size always give the same sample', () => {
  const first = drawSample(population, { sampleSize: 5, seed: 'Q4-2026' });
  const second = drawSample(population, { sampleSize: 5, seed: 'Q4-2026' });
  assert.deepEqual(keys(first.sample), keys(second.sample));
  assert.equal(first.sample.length, 5);
});

test('the order Jira returns the population in does not change the sample', () => {
  const reversed = [...population].reverse();
  const a = drawSample(population, { sampleSize: 5, seed: 'Q4-2026' });
  const b = drawSample(reversed, { sampleSize: 5, seed: 'Q4-2026' });
  assert.deepEqual(keys(a.sample), keys(b.sample));
  assert.equal(a.populationHash, b.populationHash);
});

test('the sample follows the stated rule: sha256("<seed>:<key>") ascending, first N', () => {
  const expected = population
    .map((c) => ({ key: c.key, hash: createHash('sha256').update(`Q4-2026:${c.key}`).digest('hex') }))
    .sort((a, b) => (a.hash < b.hash ? -1 : 1))
    .slice(0, 3)
    .map((c) => c.key);
  assert.deepEqual(keys(drawSample(population, { sampleSize: 3, seed: 'Q4-2026' }).sample), expected);
});

test('a different seed gives a different ranking', () => {
  const a = drawSample(population, { sampleSize: 12, seed: 'Q4-2026' });
  const b = drawSample(population, { sampleSize: 12, seed: 'Q3-2026' });
  assert.notDeepEqual(keys(a.ranked), keys(b.ranked));
});

test('ranks run from 1 and every change appears once', () => {
  const { ranked } = drawSample(population, { sampleSize: 5, seed: 's' });
  assert.deepEqual(ranked.map((c) => c.rank), population.map((_, i) => i + 1));
  assert.deepEqual(keys(ranked).sort(), keys(population).sort());
});

test('sample size is a whole number between 0 and the population size', () => {
  assert.equal(drawSample(population, { sampleSize: 2.9, seed: 's' }).sample.length, 2);
  assert.equal(drawSample(population, { sampleSize: -3, seed: 's' }).sample.length, 0);
  assert.equal(drawSample(population, { sampleSize: 'abc', seed: 's' }).sample.length, 0);
  assert.equal(drawSample(population, { sampleSize: 999, seed: 's' }).sample.length, 12);
  assert.match(drawSample(population, { sampleSize: 2.9, seed: 's' }).rule, /Sample: 2\./);
});

test('a missing seed uses the stated default, never the text "undefined"', () => {
  const result = drawSample(population, { sampleSize: 3 });
  assert.equal(result.seed, DEFAULT_SEED);
  assert.doesNotMatch(result.rule, /undefined/);
  assert.deepEqual(keys(result.sample), keys(drawSample(population, { sampleSize: 3, seed: '' }).sample));
});

test('the population fingerprint changes when the population changes and is stated in the rule', () => {
  const full = drawSample(population, { sampleSize: 3, seed: 's' });
  const smaller = drawSample(population.slice(1), { sampleSize: 3, seed: 's' });
  assert.notEqual(full.populationHash, smaller.populationHash);
  assert.equal(full.populationHash, populationHash(population));
  assert.equal(full.populationHash, createHash('sha256').update(keys(population).sort().join('\n')).digest('hex'));
  assert.ok(full.rule.includes(full.populationHash));
  assert.ok(full.rule.includes('Population: 12 change(s)'));
});
