// what the frozen close-up shows: which stretch of the last minute to magnify,
// and a ready-made stretch to put beside it. no dom.
//
// src/features.js says whether spindles are present in the last 20 s, not where
// each one is. this finds the swells inside the stretches it marked, with the
// same filter and envelope, so there is still only one judge of "spindles".
// flat stretches use the suppression ratio's own cutoff for the same reason.
import { FS } from './generator.js';
import { bandpass, envelope } from './features.js';
import { FLAT_S, FLAT_UV } from './metrics.js';
import { createPharmacodynamics } from './pharmacodynamics.js';
import { Simulation } from './simulation.js';
import { StateSource } from './states.js';

export const VIEW_S = 8;
export const VIEW_N = VIEW_S * FS;
const BAND = [12, 6]; // centre and width, Hz; one filter for every drug
const REACH_S = 20; // how far back a spindle mark was looking
const APART_S = 1.5; // spindles closer than this count as one
const TALL = 2.5; // swell over the median envelope, hand-set like the marks
const LEAD_N = 5 * FS; // trace kept before a burst: more flat than burst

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

/**
 * Flat stretches in a trace, oldest first, as { from, to } with `to` the first
 * sample after it. `to` equal to the trace's length means it has not ended.
 */
export function findFlats(x) {
  const flats = [];
  let from = 0;
  for (let i = 0; i <= x.length; i++) {
    if (i < x.length && Math.abs(x[i]) < FLAT_UV) continue;
    if (i - from >= FLAT_S * FS) flats.push({ from, to: i });
    from = i + 1;
  }
  return flats;
}

/** first sample of the view with `lead` samples before `at`, kept inside n samples */
export const viewStart = (at, n, lead = VIEW_N / 2) =>
  Math.max(0, Math.min(n - VIEW_N, Math.round(at - lead)));

/** half-overlapping views of n samples, for when there is nothing to land on */
function everyView(n) {
  const views = [];
  for (let from = n - VIEW_N; from >= 0; from -= VIEW_N / 2) views.unshift(from);
  return views;
}

/** views that put each burst's onset in the same place, opening on the longest flat */
function burstViews(flats, n) {
  const onsets = flats.filter((f) => f.to < n);
  if (!onsets.length) {
    const views = everyView(n);
    return { flats, onsets, views, open: views.length - 1 };
  }
  const length = (f) => f.to - f.from;
  return {
    flats,
    onsets,
    views: onsets.map((f) => viewStart(f.to, n, LEAD_N)),
    open: onsets.reduce((b, f, i) => (length(f) > length(onsets[b]) ? i : b), 0),
  };
}

/**
 * The last minute of one channel, with its spindles and the views to step
 * through. `bursts` is the same for flat stretches, or null if there are none.
 */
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
    // nothing marked, so open on the newest
    views = everyView(n);
    open = views.length - 1;
  }
  const flats = findFlats(x);
  const bursts = flats.length ? burstViews(flats, n) : null;
  return { x, wave, outline, t0, spindles, views, open, bursts };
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

/**
 * Surgical depth with the slow and delta of the induction peak: as tall as the
 * simulator's bursts and an index in the twenties, with no suppression at all.
 * a different seed from the propofol example, or the two look like one trace.
 */
export function slowWaveExample({ seed = 2 } = {}) {
  const params = structuredClone(new StateSource('surgical').settled());
  params.bands.slow.amp = 22;
  params.bands.delta.amp = 14;
  const sim = new Simulation({ source: { at: () => params }, seed });
  sim.advance(24);
  const x = sim.recent(0, 24 * FS);
  return { x, from: viewStart(12 * FS, x.length), sim };
}
