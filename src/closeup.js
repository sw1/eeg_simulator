// what the frozen close-up shows: which stretch of the last minute to magnify,
// and a propofol stretch to put beside it. no dom.
//
// src/features.js says whether spindles are present in the last 20 s, not where
// each one is. this finds the swells inside the stretches it marked, with the
// same filter and envelope, so there is still only one judge of "spindles".
import { FS } from './generator.js';
import { bandpass, envelope } from './features.js';
import { createPharmacodynamics } from './pharmacodynamics.js';
import { Simulation } from './simulation.js';

export const VIEW_S = 8;
export const VIEW_N = VIEW_S * FS;
const BAND = [12, 6]; // centre and width, Hz; one filter for every drug
const REACH_S = 20; // how far back a spindle mark was looking
const APART_S = 1.5; // spindles closer than this count as one
const TALL = 2.5; // swell over the median envelope, hand-set like the marks

/** the 9 to 15 Hz part of a trace and its outline, in µV */
export function rhythm(x) {
  // forwards then backwards, so a swell sits under the waves that made it
  const twice = (f, v) => f(f(v).reverse()).reverse();
  const wave = twice((v) => bandpass(v, ...BAND), x);
  // the envelope is a mean of rectified sines, which is 2/pi of their height
  const outline = twice(envelope, wave).map((v) => (v * Math.PI) / 2);
  return { wave, outline };
}

/**
 * Sample positions of the spindles in a trace, oldest first, each with where
 * it falls to half height. `marked(i)` says if sample i lies in a stretch the
 * detector marked.
 */
export function findSpindles(outline, marked = () => true) {
  const median = [...outline].sort((a, b) => a - b)[outline.length >> 1];
  const peaks = [];
  for (let i = 1; i < outline.length - 1; i++) {
    const v = outline[i];
    if (v > TALL * median && v >= outline[i - 1] && v > outline[i + 1] && marked(i)) peaks.push(i);
  }
  const kept = [];
  for (const i of peaks.sort((a, b) => outline[b] - outline[a])) {
    if (kept.every((k) => Math.abs(k.at - i) >= APART_S * FS)) {
      let from = i;
      let to = i;
      while (from > 0 && outline[from - 1] > outline[i] / 2) from -= 1;
      while (to < outline.length - 1 && outline[to + 1] > outline[i] / 2) to += 1;
      kept.push({ at: i, from, to, height: outline[i] });
    }
  }
  return kept.sort((a, b) => a.at - b.at);
}

/** first sample of the view centred on `at`, kept inside n samples */
export const viewStart = (at, n) => Math.max(0, Math.min(n - VIEW_N, Math.round(at - VIEW_N / 2)));

/** the last minute of one channel, with its spindles and the views to step through */
export function snapshot(sim, ch) {
  const n = Math.min(60 * FS, sim.n);
  const x = sim.recent(ch, n);
  const { wave, outline } = rhythm(x);
  const t0 = sim.t - n / FS;
  const marks = sim.epochs.slice(-60).filter((e) => e.marks.includes('spindle')).map((e) => e.t);
  const spindles = findSpindles(outline, (i) => {
    const t = t0 + i / FS;
    return marks.some((m) => t <= m && t > m - REACH_S);
  });
  let views;
  let open;
  if (spindles.length) {
    views = spindles.map((s) => viewStart(s.at, n));
    open = spindles.reduce((b, s, i) => (s.height > spindles[b].height ? i : b), 0);
  } else {
    // nothing marked: half-overlapping views, opening on the newest
    views = [];
    for (let from = n - VIEW_N; from >= 0; from -= VIEW_N / 2) views.unshift(from);
    open = views.length - 1;
  }
  return { x, wave, outline, t0, spindles, views, open };
}

/**
 * Propofol alone in a 50-year-old, the same orders as the guide's comparison
 * case. The drug model is read once at 11 min and held there, so this needs
 * seconds of signal instead of a whole case. The view is the middle of the
 * stretch, not one picked for looking steady.
 */
export function propofolExample({ seed = 1 } = {}) {
  const params = createPharmacodynamics({
    patient: { ageYears: 50, weightKg: 70 },
    doses: [
      { drug: 'propofol', kind: 'bolus', t: 0, dose: 1.65 },
      { drug: 'propofol', kind: 'infusion', t: 0, rate: 100 },
    ],
    events: [],
  }).at(660);
  const sim = new Simulation({ source: { at: () => params }, seed });
  sim.advance(24);
  const x = sim.recent(0, 24 * FS);
  return { x, ...rhythm(x), from: viewStart(12 * FS, x.length), sim };
}
