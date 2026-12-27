/**
 * The frozen close-up's choice of window, checked against when the generator
 * really made its spindles and bursts. The code under test never sees that.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FS } from '../src/generator.js';
import { KEEP_S, Simulation } from '../src/simulation.js';
import { createPharmacodynamics } from '../src/pharmacodynamics.js';
import {
  MINUTE_N, RIDE, VIEW_N, WAVES, cleanExample, findArtifacts, findFlats, findSpindles, minuteEnd, nearestView,
  propofolExample, rhythm, rideExamples, rebuild, slowWaveExample, snapshot, wavesViews,
} from '../src/closeup.js';
import { ARTIFACT_UV } from '../src/metrics.js';
import { bandPower, psd } from '../src/spectrum.js';
import { StateSource } from '../src/states.js';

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

/** a preset state, with the true start of every burst */
function preset(key, seed, seconds = 90) {
  const sim = new Simulation({ source: new StateSource(key), seed });
  const truth = [];
  let before = sim.generator.suppressed;
  for (let i = 0; i < seconds * 10; i++) {
    sim.advance(0.1);
    const { suppressed } = sim.generator;
    if (before && !suppressed) truth.push(sim.t);
    before = suppressed;
  }
  return { sim, truth };
}

test('the close-up lands on every burst the generator really made', () => {
  for (const seed of [1, 7, 13]) {
    const { sim, truth } = preset('burst', seed);
    const { bursts, t0, x } = snapshot(sim, 0);
    // a burst this close to either edge may have its flat stretch cut off
    const real = truth.filter((t) => t > t0 + 1 && t < sim.t - 0.5);
    const near = (t) => bursts.onsets.some((f) => Math.abs(t0 + f.to / FS - t) < 0.4);
    assert.ok(real.length >= 4, `seed ${seed}: ${real.length} real`);
    assert.ok(real.every(near), `seed ${seed}: one was missed`);
    assert.ok(bursts.onsets.length <= real.length + 2, `seed ${seed}: extra ones`);
    const longest = Math.max(...bursts.onsets.map((f) => f.to - f.from));
    const opened = bursts.onsets[bursts.open];
    assert.equal(opened.to - opened.from, longest);
    bursts.views.forEach((from, i) => {
      assert.ok(from >= 0 && from + VIEW_N <= x.length);
      const { to } = bursts.onsets[i];
      assert.ok(to >= from && to < from + VIEW_N, 'the onset is in its view');
    });
  }
});

test('awake, surgical and large slow waves have no flat stretch', () => {
  for (const key of ['awake', 'surgical']) {
    assert.equal(snapshot(preset(key, 3).sim, 0).bursts, null, key);
  }
  const { sim, x } = slowWaveExample();
  assert.deepEqual(findFlats(x), []);
  assert.equal(sim.epochs.at(-1).sr, 0);
  assert.ok(sim.epochs.at(-1).index < 30, 'and still reads deep');
});

test('a flat stretch needs half a second, and one still going has no burst', () => {
  const x = new Float32Array(20 * FS).fill(30);
  x.fill(0, 2 * FS, 2 * FS + FS / 2 - 1); // one sample short
  x.fill(0, 5 * FS, 8 * FS);
  x.fill(0, 18 * FS);
  assert.deepEqual(findFlats(x), [
    { from: 5 * FS, to: 8 * FS },
    { from: 18 * FS, to: 20 * FS },
  ]);
});

test('a minute with no burst in it still has views to step through', () => {
  const { sim } = preset('surgical', 1, 5);
  sim.scalars.suppression = 1;
  sim.advance(70);
  const { bursts } = snapshot(sim, 0);
  assert.equal(bursts.onsets.length, 0);
  assert.ok(bursts.views.length > 1);
  assert.equal(bursts.open, bursts.views.length - 1);
});

/** a preset state held still, with alpha tied to the slow wave by `coupling` */
function tied(key, coupling, seed) {
  const params = { ...new StateSource(key).settled(), coupling };
  const sim = new Simulation({ source: { at: () => params }, seed });
  sim.advance(60);
  return snapshot(sim, 0).ride;
}

test('crest and trough are told apart from the samples, and neither is invented', () => {
  for (const seed of [1, 2, 3, 4]) {
    assert.equal(tied('surgical', RIDE, seed).pattern, 'crest');
    assert.equal(tied('surgical', -RIDE, seed).pattern, 'trough');
    for (const key of ['surgical', 'awake', 'burst']) {
      const { r, pattern } = tied(key, 0, seed);
      assert.equal(pattern, null, `${key}, seed ${seed}: r ${r}`);
    }
  }
});

test('the two examples share a slow wave and a spectrum, and differ in timing', () => {
  const { crest, trough } = rideExamples();
  assert.equal(crest.pattern, 'crest');
  assert.equal(trough.pattern, 'trough');
  const slow = (e) => e.sim.recentComponent('slow', 0, 60 * FS);
  assert.deepEqual(slow(crest), slow(trough));
  const { df } = crest.spec;
  for (let hz = 1; hz < 30; hz++) {
    const gap = 10 * Math.log10(bandPower(crest.spec, hz, hz + 1) / bandPower(trough.spec, hz, hz + 1));
    assert.ok(Math.abs(gap) < 1.5, `${hz} Hz: ${gap.toFixed(2)} dB, df ${df}`);
  }
});

test('the close-up lands on every blink, from any channel, beside a clean stretch', () => {
  let paired = 0;
  for (const seed of [1, 2, 3, 4]) {
    const { sim } = preset('awake', seed);
    const blinks = sim.recentComponent('blink', 0, 60 * FS);
    // the start of each deflection the generator made, whole ones only
    const real = [...blinks.keys()].filter((i) => i > 0 && blinks[i] > 0 && !blinks[i - 1]
      && i + 0.35 * FS < blinks.length);
    assert.ok(real.length > 0, `seed ${seed}`);
    // L2 sees less than half of a blink but is rejected along with L1
    for (const ch of [0, 2]) {
      const { artifacts, epochs, t0, x } = snapshot(sim, ch);
      const { found, views, clean, open } = artifacts;
      for (const i of real) {
        assert.ok(found.some((a) => a.from >= i && a.to <= i + 0.36 * FS), `seed ${seed}: missed one`);
      }
      assert.ok(found.length <= real.length + 2, 'only a blink cut by either end is extra');
      assert.equal(found[open].peak, Math.max(...found.map((a) => a.peak)));
      views.forEach((from, k) => {
        assert.ok(from >= 0 && from + VIEW_N <= x.length);
        assert.ok(found[k].from >= from && found[k].to <= from + VIEW_N);
        if (clean[k] === null) return;
        paired += Math.abs(clean[k] - from) >= VIEW_N;
        const from0 = t0 + clean[k] / FS;
        const shown = epochs.filter((e) => e.t > from0 && e.t < from0 + VIEW_N / FS + 1.2);
        assert.ok(shown.length >= 6);
        assert.ok(shown.every((e) => !e.dirty && e.sefl > 15), 'and so are its readings');
      });
    }
  }
  assert.ok(paired > 0, 'some clean stretch shares nothing with the artifact view');
});

test('anesthesia has no artifact, and the ready-made clean stretch is clean', () => {
  for (const key of ['surgical', 'burst']) {
    assert.equal(snapshot(preset(key, 3).sim, 0).artifacts, null, key);
  }
  const { sim } = cleanExample();
  assert.ok(sim.epochs.every((e) => !e.dirty && Number.isFinite(e.sefl)));
});

test('one crossing in several pieces is one artifact, and the cutoff itself is not', () => {
  const x = new Float32Array(10 * FS);
  x.fill(ARTIFACT_UV, FS, 2 * FS);
  x[3 * FS] = 150;
  x[3 * FS + 20] = -200;
  x[6 * FS] = 160;
  assert.deepEqual(findArtifacts([new Float32Array(10 * FS), x]), [
    { from: 3 * FS, to: 3 * FS + 21, peak: 200, ch: 1 },
    { from: 6 * FS, to: 6 * FS + 1, peak: 160, ch: 1 },
  ]);
});

test('the waves add up to the trace, and a gain changes only its own wave', () => {
  for (const key of ['awake', 'surgical', 'burst']) {
    const { sim } = preset(key, 5);
    for (const ch of [0, 3]) {
      const { x, parts } = snapshot(sim, ch);
      assert.equal(parts.length, WAVES.length);
      for (const from of [0, 1234, x.length - VIEW_N]) {
        const all = rebuild(parts, WAVES.map(() => 1), from);
        const more = rebuild(parts, WAVES.map((w) => (w === 'delta' ? 2 : 1)), from);
        const none = rebuild(parts, WAVES.map(() => 0), from);
        for (let i = 0; i < VIEW_N; i++) {
          assert.ok(Math.abs(all[i] - x[from + i]) < 1e-4, `${key} ${ch} ${i}`);
          assert.ok(Math.abs(more[i] - all[i] - parts[WAVES.indexOf('delta')][from + i]) < 1e-9);
          assert.equal(none[i], 0);
        }
      }
    }
  }
});

test('more delta raises delta power and leaves the faster bands alone', () => {
  const { x, parts } = snapshot(preset('surgical', 5).sim, 0);
  const from = x.length - VIEW_N;
  const gain = (key, by) => psd(rebuild(parts, WAVES.map((w) => (w === key ? by : 1)), from), FS, 5);
  const db = (spec, lo, hi) => 10 * Math.log10(bandPower(spec, lo, hi) / bandPower(gain('delta', 1), lo, hi));
  assert.ok(db(gain('delta', 2), 1, 4) > 4);
  assert.ok(Math.abs(db(gain('delta', 2), 9, 30)) < 0.5);
  assert.ok(db(gain('alpha', 0), 9, 12) < -6);
});

test('opening the waves keeps the stretch that was on show', () => {
  const n = 60 * FS;
  assert.equal(wavesViews(n).views[wavesViews(n).open], n - VIEW_N);
  const kept = wavesViews(n, 4321);
  assert.equal(kept.views[kept.open], 4321);
  assert.deepEqual(kept.views, [...kept.views].sort((a, b) => a - b));
  const step = wavesViews(n, n - VIEW_N);
  assert.equal(new Set(step.views).size, step.views.length);
});

test('an older minute reads the same as when it was the newest', () => {
  const { sim } = dexmedetomidine(3);
  const end = sim.n;
  const then = snapshot(sim, 1);
  sim.advance(KEEP_S - 60); // its first sample is now the oldest one kept
  const now = snapshot(sim, 1, end);
  assert.equal(sim.oldest, end - MINUTE_N);
  assert.equal(now.t0, then.t0);
  assert.deepEqual(now.x, then.x);
  assert.deepEqual(now.parts, then.parts);
  assert.deepEqual(now.artifacts, then.artifacts);
  // marks made just after the minute may add a spindle, never lose one
  const kept = now.spindles.map((s) => s.at);
  assert.ok(then.spindles.length && then.spindles.every((s) => kept.includes(s.at)));
});

test('the minute in view stays inside what is kept', () => {
  const sim = new Simulation({ source: new StateSource('surgical'), seed: 1 });
  sim.advance(30);
  assert.equal(minuteEnd(sim, 0), sim.n, 'a case under a minute old has one stretch');
  assert.equal(snapshot(sim, 0).x.length, sim.n);
  sim.advance(KEEP_S + 60);
  assert.equal(minuteEnd(sim, 0), sim.oldest + MINUTE_N);
  assert.equal(minuteEnd(sim, sim.n + 1), sim.n);
  assert.equal(minuteEnd(sim, sim.n - 1000.4), sim.n - 1000);
  assert.equal(snapshot(sim, 0, minuteEnd(sim, 0)).x.length, MINUTE_N);
});

test('a tap opens the view nearest to it', () => {
  const { views } = wavesViews(MINUTE_N);
  assert.equal(nearestView(views, 0), 0);
  assert.equal(nearestView(views, MINUTE_N), views.length - 1);
  assert.equal(nearestView(views, views[4] + VIEW_N / 2 + 10), 4);
});
