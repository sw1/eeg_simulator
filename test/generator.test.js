import test from 'node:test';
import assert from 'node:assert/strict';
import { BANDS, BAND_KEYS } from '../src/params.js';
import { EegGenerator, FS, COMPONENTS, CHANNELS } from '../src/generator.js';
import { psd, bandPower } from '../src/spectrum.js';

const silent = Object.fromEntries(BAND_KEYS.map((k) => [k, { amp: 0 }]));
const only = (key, amp, rest = {}) => ({
  background: 0,
  ...rest,
  bands: { ...silent, [key]: { amp } },
});
const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

// mean spectrum over 8 s segments
function spectrum(x) {
  const n = 8 * FS;
  let total = null;
  let count = 0;
  for (let at = 0; at + n <= x.length; at += n) {
    const s = psd(x.subarray(at, at + n), FS);
    total = total ? { df: s.df, power: total.power.map((v, k) => v + s.power[k]) } : s;
    count += 1;
  }
  return { df: total.df, power: total.power.map((v) => v / count) };
}

for (const { key, lo, hi } of BANDS) {
  test(`${key}: power lands inside ${lo}-${hi} Hz at the requested amplitude`, () => {
    const gen = new EegGenerator({ seed: 11 });
    gen.step(only(key, 10), 20 * FS); // settle
    const x = gen.step(only(key, 10), 480 * FS).channels[0];
    assert.ok(Math.abs(rms(x) - 10) < 1, `rms ${rms(x)}`);
    const s = spectrum(x);
    const share = bandPower(s, lo, hi) / bandPower(s, 0, FS / 2);
    assert.ok(share > 0.85, `share in band ${share}`);
    // peak bin, ignoring dc
    const peak = s.power.indexOf(Math.max(...s.power.subarray(1))) * s.df;
    assert.ok(peak >= lo - s.df && peak <= hi, `peak ${peak} Hz`);
  });
}

test('the peak follows the requested centre frequency', () => {
  for (const freq of [8.5, 10, 12.5]) {
    const gen = new EegGenerator({ seed: 5 });
    const p = only('alpha', 10);
    p.bands.alpha = { amp: 10, freq, bw: 0.4 };
    const s = spectrum(gen.step(p, 300 * FS).channels[1]);
    let num = 0;
    let den = 0;
    s.power.forEach((v, k) => { num += v * k * s.df; den += v; });
    assert.ok(Math.abs(num / den - freq) < 0.3, `${freq}: centroid ${num / den}`);
  }
});

test('components add up to each channel exactly', () => {
  const gen = new EegGenerator({ seed: 3 });
  const { comps, channels } = gen.step({ emg: 1, blink: 1, suppression: 0.4 }, 10 * FS);
  assert.equal(comps.length, COMPONENTS.length);
  CHANNELS.forEach((_, ch) => {
    for (let i = 0; i < channels[ch].length; i++) {
      let sum = 0;
      for (const c of comps) sum += c[ch][i];
      assert.equal(channels[ch][i], Math.fround(sum));
    }
  });
});

test('more delta raises delta power and leaves alpha alone', () => {
  const make = (amp) => {
    const gen = new EegGenerator({ seed: 21 });
    return spectrum(gen.step({ bands: { delta: { amp }, alpha: { amp: 8 } } }, 300 * FS).channels[0]);
  };
  const low = make(5);
  const high = make(20);
  assert.ok(bandPower(high, 1, 4) / bandPower(low, 1, 4) > 8);
  const alpha = bandPower(high, 8, 13) / bandPower(low, 8, 13);
  assert.ok(alpha > 0.9 && alpha < 1.15, `alpha changed by ${alpha}`);
});

test('the same seed repeats, whatever the block size', () => {
  const a = new EegGenerator({ seed: 9 }).step({}, 100).channels[2];
  const gen = new EegGenerator({ seed: 9 });
  const b = [...gen.step({}, 50).channels[2], ...gen.step({}, 50).channels[2]];
  assert.deepEqual([...a], b);
});

test('asym 1 silences brain signal on the right', () => {
  const gen = new EegGenerator({ seed: 2 });
  const { channels } = gen.step({ asym: 1 }, 20 * FS);
  assert.ok(rms(channels[0]) > 10 * rms(channels[1]));
});

test('spindle setting makes alpha intermittent', () => {
  const spread = (spindle) => {
    const gen = new EegGenerator({ seed: 4 });
    const x = gen.step(only('alpha', 10, { spindle }), 240 * FS).comps[3][0];
    const quarters = [];
    for (let i = 0; i < x.length; i += FS / 2) quarters.push(rms(x.subarray(i, i + FS / 2)));
    quarters.sort((a, b) => a - b);
    return quarters[Math.floor(quarters.length / 2)];
  };
  assert.ok(spread(1) < 0.2 * spread(0));
});

test('coupling moves alpha onto the crests or troughs and keeps its size', () => {
  const make = (coupling) => {
    const params = { ...only('alpha', 8), coupling };
    params.bands.slow = { amp: 14 };
    const { comps } = new EegGenerator({ seed: 4 }).step(params, 300 * FS);
    return { slow: comps[COMPONENTS.indexOf('slow')][0], alpha: comps[COMPONENTS.indexOf('alpha')][0] };
  };
  const split = ({ slow, alpha }) => {
    const part = (keep) => rms(alpha.filter((_, i) => keep(slow[i])));
    return part((v) => v > 0) / part((v) => v < 0);
  };
  const off = make(0);
  const crest = make(0.8);
  const trough = make(-0.8);
  assert.ok(Math.abs(split(off) - 1) < 0.15, `off ${split(off)}`);
  assert.ok(split(crest) > 2, `crest ${split(crest)}`);
  assert.ok(split(trough) < 0.5, `trough ${split(trough)}`);
  assert.deepEqual(crest.slow, off.slow);
  for (const { alpha } of [crest, trough]) {
    assert.ok(Math.abs(rms(alpha) / rms(off.alpha) - 1) < 0.07, `rms ${rms(alpha)}`);
  }
});
