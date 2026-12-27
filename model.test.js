import test from 'node:test';
import assert from 'node:assert/strict';
import { upper, zFor, srm, falsePositiveRisk, exaggeration, usersPerArm, review, LOOK_ALPHA } from './model.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const base = { splitB: 0.5, baseline: 0.1, lift: 0.1, looks: 1, success: 0.33 };

test('normal tail matches known values', () => {
  near(upper(1.96), 0.025, 1e-4); near(upper(0), 0.5, 1e-6); near(zFor(0.025), 1.96, 1e-3);
});

test('false positive risk reproduces the five values Kohavi published', () => {
  for (const [s, f] of [[0.33, 0.059], [0.2, 0.111], [0.15, 0.15], [0.1, 0.22], [0.08, 0.264]]) near(falsePositiveRisk(0.05, 0.8, s), f, 0.002);
});

test('uneven split is caught, and a small wobble is not', () => {
  assert.ok(srm(50000, 48500, 0.5).p < 0.0005);
  assert.ok(srm(50000, 49800, 0.5).p > 0.05);
  near(srm(9000, 1000, 0.1).p, 1, 1e-6);
});

test('winners are exaggerated more when power is low', () => {
  near(exaggeration(1.96 + 0.8416, 1.96), 1.13, 0.01);
  near(exaggeration(1.96, 1.96), 1.41, 0.01);
});

test('per-look limits hold the overall false alarm rate near 5%', () => {
  let s = 11;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  for (const looks of [2, 5, 10]) {
    const crit = zFor(LOOK_ALPHA[looks] / 2); let alarms = 0; const runs = 40000;
    for (let i = 0; i < runs; i++) { let sum = 0; for (let k = 1; k <= looks; k++) { sum += gauss(); if (Math.abs(sum / Math.sqrt(k)) > crit) { alarms++; break; } } }
    near(alarms / runs, 0.05, 0.005);
  }
});

test('sample size agrees with a standard calculator', () => {
  // 10% baseline, 10% relative lift, 80% power, 5% two-sided: about 14,750 per arm.
  near(usersPerArm(0.1, 0.1), 14750, 40);
});

test('each verdict is reachable', () => {
  const v = (o) => review({ ...base, ...o }).verdict;
  assert.equal(v({ nA: 20000, cA: 2000, nB: 20000, cB: 2240 }), 'ship');
  assert.equal(v({ nA: 20000, cA: 2000, nB: 18900, cB: 2120 }), 'broken');
  assert.equal(v({ nA: 20000, cA: 2000, nB: 20000, cB: 1760 }), 'harm');
  assert.equal(v({ nA: 16000, cA: 1600, nB: 16000, cB: 1715, looks: 8 }), 'peeked');
  assert.equal(v({ nA: 1500, cA: 150, nB: 1500, cB: 190, success: 0.1 }), 'replicate');
  assert.equal(v({ nA: 40000, cA: 4000, nB: 40000, cB: 4010 }), 'ruled-out');
  assert.equal(v({ nA: 1000, cA: 100, nB: 1000, cB: 106 }), 'unclear');
});

import { parsePaste, problem, changedMind } from './model.js';
test('pasted dashboard numbers are read in common layouts', () => {
  const want = { nA: 16000, cA: 1600, nB: 16100, cB: 1715 };
  for (const t of ['Control 16,000 1,600 10.0%\nVariant 16,100 1,715 10.65%', '16000\t1600\n16100\t1715', 'A: 1600 of 16000 (10%)\nB: 1715 of 16100 (+6.5%)']) assert.deepEqual(parsePaste(t), want, t);
  assert.equal(parsePaste('16000 1600'), null); assert.equal(parsePaste('hello'), null);
});
test('form problems name the field to fix', () => {
  const ok = { nA: 100, cA: 10, nB: 100, cB: 12, baseline: 10, lift: 10, splitB: 50, looks: 1, success: 20 };
  assert.equal(problem(ok), null); assert.equal(problem({ ...ok, cB: 100 }).field, 'cB'); assert.equal(problem({ ...ok, looks: NaN }).field, 'looks');
});
test('changed mind only when the check disagrees', () => {
  assert.equal(changedMind('ship', 'ship'), false); assert.equal(changedMind('ship', 'peeked'), true); assert.equal(changedMind('unsure', 'ship'), false); assert.equal(changedMind('drop', 'ruled-out'), false);
});
