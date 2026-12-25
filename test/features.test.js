/**
 * The pattern detectors, driven by the real signal chain.
 *
 * Every assertion runs a case and reads the marks the detectors put on the
 * epochs. Nothing here tells the detector what is running, which is the point:
 * a spindle has to be found in the drawn samples, or it is not found at all.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/simulation.js';
import { StateSource } from '../src/states.js';
import { createPharmacodynamics } from '../src/pharmacodynamics.js';
import { envelopeShape, readEpoch } from '../src/features.js';
import { psd } from '../src/spectrum.js';
import { FS } from '../src/generator.js';

/** share of the last epochs that carry a mark */
function marks(source, seconds, seed = 9) {
  const sim = new Simulation({ source, seed });
  sim.advance(seconds);
  const late = sim.epochs.slice(-40);
  const share = (key) => late.filter((e) => e.marks.includes(key)).length / late.length;
  return { share, sim };
}

const drugs = (doses, patient = { ageYears: 50 }) =>
  createPharmacodynamics({ patient, doses, events: [] });

test('a bursting rhythm and a steady one are told apart by their envelope', () => {
  // the same 13 Hz wave, once continuous and once in 1 s bursts every 4 s
  const n = 20 * FS;
  const steady = new Float32Array(n);
  const bursting = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / FS;
    const wave = Math.sin(2 * Math.PI * 13 * t);
    steady[i] = 10 * wave;
    bursting[i] = t % 4 < 1 ? 10 * wave * Math.sin(Math.PI * (t % 4)) ** 2 : 0;
  }
  assert.ok(envelopeShape(bursting, 13, 3).pulsing > 0.6, 'bursts pulse');
  assert.ok(envelopeShape(steady, 13, 3).pulsing < 0.3, 'a steady rhythm does not');
});

test('dexmedetomidine is marked as spindles, propofol as a steady alpha', () => {
  const dex = marks(drugs([
    { drug: 'dexmedetomidine', kind: 'bolus', t: 0, dose: 1 },
    { drug: 'dexmedetomidine', kind: 'infusion', t: 0, rate: 0.7 },
  ]), 1800);
  assert.ok(dex.share('spindle') > 0.4, `spindles marked ${dex.share('spindle')}`);
  assert.ok(dex.share('alpha') < 0.2, `steady alpha marked ${dex.share('alpha')}`);

  const prop = marks(drugs([
    { drug: 'propofol', kind: 'bolus', t: 0, dose: 2 },
    { drug: 'propofol', kind: 'infusion', t: 0, rate: 110 },
  ]), 2400);
  assert.ok(prop.share('alpha') > 0.8, `steady alpha marked ${prop.share('alpha')}`);
  assert.equal(prop.share('spindle'), 0, 'and never as spindles');
});

test('an awake trace is left alone, and suppression is marked as bursts', () => {
  const awake = marks(new StateSource('awake'), 300);
  for (const key of ['spindle', 'alpha', 'theta', 'fast']) {
    assert.equal(awake.share(key), 0, `${key} should not be marked awake`);
  }
  const burst = marks(new StateSource('burst'), 400);
  assert.ok(burst.share('burst') > 0.4, `bursts marked ${burst.share('burst')}`);
});

test('a volatile gets its theta hump, ketamine its fast activity', () => {
  const sevo = marks(drugs([{ drug: 'sevoflurane', kind: 'inhaled', t: 0, mac: 1.15 }]), 1200);
  assert.ok(sevo.share('theta') > 0.4, `theta marked ${sevo.share('theta')}`);

  const ket = marks(drugs([{ drug: 'ketamine', kind: 'bolus', t: 0, dose: 2 }]), 420);
  assert.ok(ket.share('fast') > 0.5, `fast activity marked ${ket.share('fast')}`);
});

test('blinks while awake are never marked as bursts', () => {
  for (const seed of [1, 2, 3]) {
    const sim = new Simulation({ source: new StateSource('awake'), seed });
    sim.advance(600);
    const count = (f) => sim.epochs.filter(f).length;
    assert.ok(count((e) => e.artifact) > 10, 'there are blinks to be fooled by');
    assert.equal(count((e) => e.marks.includes('burst')), 0, `seed ${seed}`);
  }
});

test('a rejected epoch argues for no pattern, a flat one only for bursts', () => {
  const x = Float32Array.from({ length: 4 * FS }, (_, i) => 10 * Math.sin((2 * Math.PI * 10 * i) / FS));
  const read = (epoch) => readEpoch(psd(x, FS), x, epoch);
  assert.equal(read({}).alpha.on, true);
  assert.equal(read({ artifact: true }).alpha.on, false);
  assert.equal(read({ artifact: true }).burst.on, false);
  assert.equal(read({ flat: true }).burst.on, true);
});
