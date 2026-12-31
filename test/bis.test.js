import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bisFromIndex, bisLinear, BisTrend, PSI_CURVE, BIS_CURVE, CROSS_CHECK,
} from '../src/bis.js';
import { Simulation } from '../src/simulation.js';
import { StateSource } from '../src/states.js';

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

test('the map is monotonic and stays on the scale', () => {
  let last = -1;
  for (let i = 0; i <= 100; i++) {
    const b = bisFromIndex(i);
    assert.ok(b >= 0 && b <= 100, `index ${i} -> ${b}`);
    assert.ok(b > last, `not rising at ${i}: ${b} after ${last}`);
    last = b;
  }
  assert.ok(Number.isNaN(bisFromIndex(NaN)));
});

test('the ends meet the published anchors', () => {
  // at PSI's own E0 the two sigmoids must agree with BIS's E0
  assert.ok(Math.abs(bisFromIndex(PSI_CURVE.e0) - BIS_CURVE.e0) < 0.5);
  // Shiraishi measured the awake pair as PSI 90.8, BIS 93.5
  assert.ok(Math.abs(bisFromIndex(90.8) - 93.5) < 2);
  // an isoelectric trace reads zero on both, below the drug curve's asymptote
  assert.equal(bisFromIndex(0), 0);
  assert.ok(Math.abs(bisFromIndex(PSI_CURVE.eMax) - BIS_CURVE.eMax) < 0.5);
});

test('BIS reads higher than the index through the clinical range', () => {
  for (const i of [20, 30, 40, 50, 60]) {
    assert.ok(bisFromIndex(i) > i + 2, `index ${i} -> ${bisFromIndex(i)}`);
  }
  // and the gap sits inside the limits of agreement Shiraishi measured
  const [lo, hi] = CROSS_CHECK.loa;
  for (const i of [20, 30, 40, 50, 60]) {
    const gap = bisFromIndex(i) - i;
    assert.ok(gap > lo && gap < hi, `gap ${gap} at ${i}`);
  }
});

test('the two mappings agree to within the measured scatter', () => {
  // the straight line from 994 paired readings is the cross-check, not the
  // driver, so the curves only have to stay inside its limits of agreement
  for (let i = 5; i <= 85; i += 5) {
    const diff = bisFromIndex(i) - bisLinear(i);
    assert.ok(Math.abs(diff) < 12, `index ${i}: curves ${bisFromIndex(i)}, line ${bisLinear(i)}`);
  }
});

test('BIS is no jumpier than the index it comes from', () => {
  // the ke0 difference is deliberately not modelled: a lead on the measured
  // index's own slope was noisier than the lead was large. see src/bis.js.
  const source = new StateSource('awake');
  const sim = new Simulation({ source, seed: 7 });
  source.select('surgical', 0);
  sim.advance(900);
  const late = sim.epochs.slice(-200);
  const sd = (xs) => {
    const m = mean(xs);
    return Math.sqrt(mean(xs.map((v) => (v - m) ** 2)));
  };
  const index = sd(late.map((e) => e.index));
  const bis = sd(late.map((e) => e.bis));
  assert.ok(bis < index * 1.5, `bis SD ${bis} against index SD ${index}`);
});

test('muscle activity lifts BIS by a few points, not many', () => {
  const quiet = new BisTrend();
  const busy = new BisTrend();
  quiet.push(60, 10);
  busy.push(60, 100);
  const lift = busy.value - quiet.value;
  assert.ok(lift > 2 && lift < 6, `lift ${lift}`);
});

test('the simulation carries a BIS value on every epoch', () => {
  const source = new StateSource('awake');
  const sim = new Simulation({ source, seed: 7 });
  source.select('surgical', 0);
  sim.advance(600);
  const late = sim.epochs.slice(-100);
  assert.ok(late.every((e) => Number.isFinite(e.bis)));
  const bis = mean(late.map((e) => e.bis));
  const index = mean(late.map((e) => e.index));
  // surgical depth: the index sits in PSi's 25-50 band and BIS in its own 40-60
  assert.ok(index > 25 && index < 50, `index ${index}`);
  assert.ok(bis > 40 && bis < 60, `bis ${bis}`);
});

test('BIS does not fall as far as the index in burst suppression', () => {
  const source = new StateSource('awake');
  const sim = new Simulation({ source, seed: 7 });
  source.select('burst', 0);
  sim.advance(1200);
  const late = sim.epochs.slice(-100);
  const bis = mean(late.map((e) => e.bis));
  const index = mean(late.map((e) => e.index));
  assert.ok(bis > index, `bis ${bis} should stay above index ${index}`);
});
