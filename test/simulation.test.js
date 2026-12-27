import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/simulation.js';
import { StateSource, STATES } from '../src/states.js';
import { resolveParams, DEFAULTS } from '../src/params.js';
import { FS, COMPONENTS } from '../src/generator.js';

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

function settle(key, seconds = 600) {
  const source = new StateSource('awake');
  const sim = new Simulation({ source, seed: 7 });
  source.select(key, 0);
  sim.advance(seconds);
  const late = sim.epochs.slice(-100);
  const avg = (field) => mean(late.map((e) => e[field]).filter(Number.isFinite));
  return { sim, late, avg };
}

test('index orders the states the way a monitor should', () => {
  const awake = settle('awake').avg('index');
  const surgical = settle('surgical').avg('index');
  const burst = settle('burst').avg('index');
  assert.ok(awake > 80, `awake ${awake}`);
  assert.ok(surgical > 25 && surgical < 50, `surgical ${surgical}`);
  assert.ok(burst < 25, `burst ${burst}`);
});

test('suppression ratio is measured and tracks the target', () => {
  assert.ok(Math.abs(settle('burst', 1200).avg('sr') - 60) < 12);
  assert.ok(settle('surgical').avg('sr') < 1);
});

test('surgical depth has an alpha peak with a dip on each side', () => {
  const { late } = settle('surgical');
  const at = (hz) => mean(late.map((e) => e.left[Math.round(hz / e.df)]));
  assert.ok(at(10) > 3 * at(6), 'dip in theta');
  assert.ok(at(10) > 10 * at(20), 'little beta');
  assert.ok(at(0.75) > at(10), 'slow power dominates');
});

test('a blink blanks the spectral edge instead of making awake look deep', () => {
  const { late } = settle('awake');
  assert.ok(late.some((e) => e.dirty && !e.artifact), 'also after its own epoch');
  for (const e of late) {
    if (e.dirty) assert.ok(Number.isNaN(e.sefl) && Number.isNaN(e.sefr));
    else assert.ok(e.sefl > 15 && e.sefr > 15, `${e.sefl}, ${e.sefr}`);
  }
});

test('blinks are flagged as artifact when awake, not under anesthesia', () => {
  assert.ok(settle('awake').late.some((e) => e.artifact));
  assert.ok(!settle('surgical').late.some((e) => e.artifact));
});

test('emergence ends awake', () => {
  const { sim, avg } = settle('emergence');
  assert.ok(avg('index') > 80);
  assert.deepEqual(sim.params, resolveParams(STATES[0].steps[0][1]));
});

test('sliders override the source and muted bands vanish from the trace', () => {
  const sim = new Simulation({ source: new StateSource('surgical'), seed: 1 });
  sim.overrides.delta = { amp: 25 };
  sim.muted.add('alpha');
  sim.advance(20);
  assert.equal(sim.params.bands.delta.amp, 25);
  const alpha = sim.recentComponent('alpha', 0, FS);
  assert.ok(alpha.every((v) => Math.abs(v) < 0.01));
});

test('stored components still add up to the stored trace', () => {
  const sim = new Simulation({ source: new StateSource('awake'), seed: 1 });
  sim.advance(75); // past the 60 s ring buffer
  const x = sim.recent(1, 500);
  const parts = COMPONENTS.map((k) => sim.recentComponent(k, 1, 500));
  x.forEach((v, i) => assert.equal(v, Math.fround(parts.reduce((s, p) => s + p[i], 0))));
});

test('a plug-in source may return only the fields it models', () => {
  const sim = new Simulation({
    source: { at: (t) => ({ bands: { alpha: { amp: t } }, suppression: 7 }) },
  });
  sim.advance(5);
  assert.ok(sim.params.bands.alpha.amp > 4);
  assert.equal(sim.params.bands.beta.amp, DEFAULTS.bands.beta.amp);
  assert.equal(sim.params.suppression, 1, 'clamped');
});

test('switching waves off does not read as burst suppression', () => {
  const run = (key) => {
    const sim = new Simulation({ source: new StateSource(key), seed: 3 });
    for (const band of ['slow', 'delta', 'theta', 'alpha', 'beta']) sim.muted.add(band);
    sim.advance(600);
    return sim.epochs.slice(-300);
  };
  assert.ok(run('surgical').every((e) => !e.flat && e.sr === 0));
  // real suppression still shows with the same waves off
  assert.ok(Math.abs(mean(run('burst').map((e) => e.sr)) - 60) < 15);
});

test('a source reports how long the chosen state still takes', () => {
  const source = new StateSource('surgical');
  assert.equal(source.remaining(50).left, 0);
  source.select('emergence', 100);
  assert.deepEqual(source.remaining(130), { left: 210, total: 240 });
  assert.equal(source.remaining(400).left, 0);
});

test('suppression set by hand gates the signal and reads back as SR', () => {
  const sim = new Simulation({ source: new StateSource('surgical'), seed: 5 });
  sim.advance(300);
  assert.ok(sim.epochs.slice(-50).every((e) => e.sr === 0), 'nothing to start with');
  sim.scalars.suppression = 0.6;
  sim.refresh();
  sim.advance(300);
  const sr = mean(sim.epochs.slice(-50).map((e) => e.sr));
  assert.ok(Math.abs(sr - 60) < 15, `suppression ratio ${sr.toFixed(1)}`);
  assert.ok(sim.epochs.slice(-50).some((e) => e.flat), 'and shows as flat epochs');
});
