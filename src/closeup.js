// what the frozen close-up shows: which stretch of a minute to magnify,
// and a ready-made stretch to put beside it. no dom.
//
// src/features.js says whether spindles are present in the last 20 s, not where
// each one is. this finds the swells inside the stretches it marked, with the
// same filter and envelope, so there is still only one judge of "spindles".
// flat stretches and artifacts use the monitor's own cutoffs for the same reason.
import { FS, CHANNELS } from './generator.js';
import { bandpass, envelope } from './features.js';
import { ARTIFACT_UV, EPOCH_S, FLAT_S, FLAT_UV, WINDOW_S } from './metrics.js';
import { BAND_KEYS } from './params.js';
import { createPharmacodynamics } from './pharmacodynamics.js';
import { Simulation } from './simulation.js';
import { psd } from './spectrum.js';
import { StateSource } from './states.js';

export const VIEW_S = 8;
export const VIEW_N = VIEW_S * FS;
export const MINUTE_N = 60 * FS;
const EXAMPLE_S = 60; // the ready-made cases need no more, and each keeps its own samples
const BAND = [12, 6]; // centre and width, Hz; one filter for every drug
const REACH_S = 20; // how far back a spindle mark was looking
const APART_S = 1.5; // spindles closer than this count as one
const TALL = 2.5; // swell over the median envelope, hand-set like the marks
const SLOW_BAND = [0.6, 1];
const ALPHA_BAND = [10.5, 5]; // wide enough for an old patient's 8 Hz alpha
export const CLEAR = 0.25; // correlation worth naming, hand-set: see the tests
export const RIDE = 0.8; // how strongly the switch and the examples couple alpha
const LEAD_N = 5 * FS; // trace kept before a burst: more flat than burst
export const WAVES = [...BAND_KEYS, 'rest']; // what the trace is taken apart into
const JOIN_S = 0.25; // muscle on a blink crosses the cutoff more than once

// forwards then backwards, so a swell sits under the waves that made it
const twice = (f, v) => f(f(v).reverse()).reverse();

/** one band of a trace, 9 to 15 Hz unless told otherwise, and its outline, in µV */
export function rhythm(x, band = BAND) {
  const wave = twice((v) => bandpass(v, ...band), x);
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

/**
 * Where any channel goes past the artifact cutoff, oldest first, as
 * { from, to, peak, ch }: the monitor rejects all four channels together, so
 * one is enough. `peak` is the largest size reached, in µV, and `ch` where.
 */
export function findArtifacts(channels) {
  const found = [];
  for (let i = 0; i < channels[0].length; i++) {
    let ch = 0;
    for (let k = 1; k < channels.length; k++) {
      if (Math.abs(channels[k][i]) > Math.abs(channels[ch][i])) ch = k;
    }
    const size = Math.abs(channels[ch][i]);
    if (size <= ARTIFACT_UV) continue;
    const last = found.at(-1);
    if (last && i - last.to < JOIN_S * FS) {
      last.to = i + 1;
      if (size > last.peak) Object.assign(last, { peak: size, ch });
    } else found.push({ from: i, to: i + 1, peak: size, ch });
  }
  return found;
}

/**
 * How the size of the alpha follows the slow wave, from the samples alone.
 * `r` is the correlation of alpha's outline with the slow wave: above 0 it is
 * largest on the crests (peak-max), below 0 in the troughs (trough-max).
 */
export function findRide(x) {
  const slow = twice((v) => bandpass(v, ...SLOW_BAND), x);
  const { wave: alpha, outline } = rhythm(x, ALPHA_BAND);
  const skip = Math.min(2 * FS, x.length >> 2); // the filters settling, both ends
  const a = outline.subarray(skip, x.length - skip);
  const s = slow.subarray(skip, x.length - skip);
  const mean = (v) => v.reduce((sum, y) => sum + y, 0) / v.length;
  const ma = mean(a);
  const ms = mean(s);
  let as = 0;
  let aa = 0;
  let ss = 0;
  for (let i = 0; i < a.length; i++) {
    as += (a[i] - ma) * (s[i] - ms);
    aa += (a[i] - ma) ** 2;
    ss += (s[i] - ms) ** 2;
  }
  const r = aa > 0 && ss > 0 ? as / Math.sqrt(aa * ss) : 0;
  const pattern = r > CLEAR ? 'crest' : r < -CLEAR ? 'trough' : null;
  return { slow, alpha, r, pattern };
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
 * Views centred on each artifact, opening on the largest, and for each the
 * nearest clean view, or null. Clean covers every reading drawn under it: each
 * one looks back a whole analysis window, and the last may end past the view.
 */
function artifactViews(found, n) {
  const before = WINDOW_S * FS;
  const after = VIEW_N + Math.round(EPOCH_S * FS);
  const clean = [];
  const edges = [0, ...found.flatMap((a) => [a.from, a.to]), n];
  for (let k = 0; k < edges.length; k += 2) {
    const first = edges[k] + before;
    const last = edges[k + 1] - after;
    if (last >= first) clean.push([first, last]);
  }
  const views = found.map((a) => viewStart((a.from + a.to) / 2, n));
  // the nearest one that shares none of the artifact's view, if there is one
  const nearest = (view) => {
    const starts = clean.flatMap(([a, b]) => [view - VIEW_N, view, view + VIEW_N]
      .map((at) => Math.max(a, Math.min(b, at))));
    const cost = (at) => {
      const gap = Math.abs(at - view);
      return gap < VIEW_N ? n + VIEW_N - gap : gap;
    };
    return starts.length ? starts.reduce((best, at) => (cost(at) < cost(best) ? at : best)) : null;
  };
  return {
    found,
    views,
    clean: views.map(nearest),
    open: found.reduce((b, a, i) => (a.peak > found[b].peak ? i : b), 0),
  };
}

/**
 * The waves the generator added up to make the trace, one per entry of WAVES.
 * read back, not filtered out: neighbouring bands overlap, so a filter gives
 * each band some of the next one's power and the pieces stop matching.
 */
function wavesOf(sim, ch, n, end) {
  const parts = BAND_KEYS.map((key) => sim.recentComponent(key, ch, n, end));
  const rest = new Float64Array(n);
  for (const key of ['background', 'emg', 'blink']) {
    sim.recentComponent(key, ch, n, end).forEach((v, i) => { rest[i] += v; });
  }
  return [...parts, rest];
}

/** the view from `from` put back together, each wave times its gain */
export function rebuild(parts, gains, from) {
  const out = new Float64Array(VIEW_N);
  parts.forEach((v, k) => {
    for (let i = 0; i < VIEW_N; i++) out[i] += gains[k] * v[from + i];
  });
  return out;
}

/** the views to step through, with `from` among them and open, else the newest */
export function wavesViews(n, from = null) {
  const steps = everyView(n);
  if (from === null) return { views: steps, open: steps.length - 1 };
  const views = [...new Set([...steps, from])].sort((a, b) => a - b);
  return { views, open: views.indexOf(from) };
}

/** the end of a minute that lies wholly inside the samples kept, nearest to `end` */
export const minuteEnd = (sim, end) =>
  Math.min(sim.n, Math.max(sim.oldest + MINUTE_N, Math.round(end)));

/** which view holds sample `at` nearest its middle */
export const nearestView = (views, at) => views.reduce((best, from, i) => (
  Math.abs(from + VIEW_N / 2 - at) < Math.abs(views[best] + VIEW_N / 2 - at) ? i : best), 0);

/**
 * The minute of one channel that ends at sample `end`, the newest unless told
 * otherwise, with its spindles and the views to step through. `bursts` is the
 * same for flat stretches, or null if there are none, `artifacts` likewise for
 * samples past the cutoff, `ride` for how alpha follows the slow wave, and
 * `parts` the waves that add up to it. one minute and not everything kept,
 * because filtering all ten holds up a phone for about half a second.
 */
export function snapshot(sim, ch, end = sim.n) {
  const n = Math.min(MINUTE_N, end - sim.oldest);
  const x = sim.recent(ch, n, end);
  const { wave, outline } = rhythm(x);
  const t0 = (end - n) / FS;
  // a mark looks back, so one made after this minute can still be about it
  const marks = sim.epochs
    .filter((e) => e.t >= t0 && e.t < end / FS + REACH_S && e.marks.includes('spindle'))
    .map((e) => e.t);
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
  const steps = everyView(n);
  const ride = { ...findRide(x), views: steps, open: steps.length - 1 };
  const found = findArtifacts(CHANNELS.map((_, k) => sim.recent(k, n, end)));
  const artifacts = found.length ? artifactViews(found, n) : null;
  const { epochs } = sim;
  const parts = wavesOf(sim, ch, n, end);
  return { x, wave, outline, t0, epochs, spindles, views, open, bursts, ride, artifacts, parts };
}

const propofolAt11Min = () => createPharmacodynamics({
  patient: { ageYears: 50, weightKg: 70 },
  doses: [
    { drug: 'propofol', kind: 'bolus', t: 0, dose: 1.65 },
    { drug: 'propofol', kind: 'infusion', t: 0, rate: 100 },
  ],
  events: [],
}).at(660);

/**
 * Propofol alone in a 50-year-old, the same orders as the guide's comparison
 * case. The drug model is read once at 11 min and held there, so this needs
 * seconds of signal instead of a whole case. The view is the middle of the
 * stretch, not one picked for looking steady.
 */
export function propofolExample({ seed = 1 } = {}) {
  const params = propofolAt11Min();
  const sim = new Simulation({ source: { at: () => params }, seed, keepS: EXAMPLE_S });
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
  const sim = new Simulation({ source: { at: () => params }, seed, keepS: EXAMPLE_S });
  sim.advance(24);
  const x = sim.recent(0, 24 * FS);
  return { x, from: viewStart(12 * FS, x.length), sim };
}

/** the awake preset with its blinks left out, for a case with no clean stretch */
export function cleanExample({ seed = 3 } = {}) {
  const params = { ...new StateSource('awake').settled(), blink: 0 };
  const sim = new Simulation({ source: { at: () => params }, seed, keepS: EXAMPLE_S });
  sim.advance(24);
  const x = sim.recent(0, 24 * FS);
  return { x, t0: 0, epochs: sim.epochs, from: viewStart(12 * FS, x.length), sim };
}

/**
 * The propofol example twice over from one seed, so the slow wave and every
 * other band match and only where the alpha is largest differs. A minute of
 * it, because eight seconds is too short to compare two spectra by eye. The
 * seed was picked, out of 60, for a stretch that shows both patterns plainly:
 * a typical eight seconds is less tidy, as the learner's own case will show.
 */
export function rideExamples({ seed = 38 } = {}) {
  const make = (coupling) => {
    const params = { ...propofolAt11Min(), coupling };
    const sim = new Simulation({ source: { at: () => params }, seed, keepS: EXAMPLE_S });
    sim.advance(60);
    const x = sim.recent(0, 60 * FS);
    return { x, ...findRide(x), from: viewStart(30 * FS, x.length), spec: meanSpectrum(sim), sim };
  };
  return { crest: make(RIDE), trough: make(-RIDE) };
}

/** the last minute's spectrum, averaged over 4 s stretches of all four channels */
function meanSpectrum(sim) {
  const n = 4 * FS;
  const specs = CHANNELS.flatMap((_, ch) => {
    const x = sim.recent(ch, 60 * FS);
    return Array.from({ length: 15 }, (__, i) => psd(x.subarray(i * n, (i + 1) * n), FS));
  });
  return {
    df: specs[0].df,
    power: specs[0].power.map((_, k) => specs.reduce((sum, s) => sum + s.power[k], 0) / specs.length),
  };
}
