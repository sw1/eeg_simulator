/**
 * The frozen close-up's choice of window, checked against when the generator
 * really made its spindles. The code under test never sees that.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FS } from '../src/generator.js';
import { Simulation } from '../src/simulation.js';
import { createPharmacodynamics } from '../src/pharmacodynamics.js';
import { VIEW_N, findSpindles, propofolExample, rhythm, snapshot } from '../src/closeup.js';

/** dexmedetomidine held at steady state, with the true spindle times */
function dexmedetomidine(seed) {
  const params = createPharmacodynamics({
    patient: { ageYears: 50, weightKg: 70 },
    doses: [
      { drug: 'dexmedetomidine', kind: 'bolus', t: 0, dose: 1 },
      { drug: 'dexmedetomidine', kind: 'infusion', t: 0, rate: 0.7 },
    ],
    events: [],
  }).at(900);
  const sim = new Simulation({ source: { at: () => params }, seed });
  const truth = [];
  let before = sim.generator.spindle.age;
  for (let i = 0; i < 900; i++) {
    sim.advance(0.1);
    const { age, length } = sim.generator.spindle;
    if (age < before) truth.push([sim.t - age, sim.t - age + length]);
    before = age;
  }
  return { sim, truth };
}

test('the close-up lands on spindles the generator really made', () => {
  let found = 0;
  let right = 0;
  for (const seed of [3, 7, 11]) {
    const { sim, truth } = dexmedetomidine(seed);
    const shot = snapshot(sim, 0);
    assert.ok(shot.spindles.length >= 4, `seed ${seed}: ${shot.spindles.length} found`);
    const real = (s) => truth.some(([a, b]) => {
      const t = shot.t0 + s.at / FS;
      return t > a - 0.2 && t < b + 0.2;
    });
    assert.ok(real(shot.spindles[shot.open]), `seed ${seed}: opens on a real one`);
    found += shot.spindles.length;
    right += shot.spindles.filter(real).length;
  }
  assert.ok(right / found > 0.85, `${right} of ${found} were real`);
});

test('every view is a full window inside the stored minute', () => {
  const shot = snapshot(dexmedetomidine(3).sim, 0);
  for (const from of shot.views) assert.ok(from >= 0 && from + VIEW_N <= shot.x.length);
});

test('the propofol example is a steady alpha, and finds no spindles', () => {
  const { sim } = propofolExample();
  assert.ok(sim.features.some((f) => f.key === 'alpha'));
  sim.advance(60);
  const shot = snapshot(sim, 0);
  assert.equal(shot.spindles.length, 0);
  assert.equal(shot.open, shot.views.length - 1, 'opens on the newest stretch');
});

test('the outline sits on the swell that made it, at its height', () => {
  const x = new Float32Array(20 * FS);
  for (let i = 0; i < x.length; i++) {
    const t = i / FS - 10;
    x[i] = 10 * Math.exp(-(t ** 2)) * Math.sin(2 * Math.PI * 12 * t);
  }
  const [s, ...rest] = findSpindles(rhythm(x).outline);
  assert.equal(rest.length, 0);
  assert.ok(Math.abs(s.at / FS - 10) < 0.05, `centred at ${s.at / FS} s`);
  assert.ok(s.height > 8 && s.height < 11, `${s.height} µV high`);
});
