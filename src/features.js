// pattern detectors for teaching labels.
//
// everything here reads the generated samples and their spectrum, never the
// params, so a label can be wrong exactly where a monitor's would be: muscle
// read as gamma, a waxing alpha read as a spindle, a hand-muted band missing.
// that is the point. nothing in this file knows which drug is running.
import { FS } from './generator.js';
import { psd, bandPower } from './spectrum.js';

// two epochs on and two off, so a label does not flicker between columns
const ON_EPOCHS = 2;
const OFF_EPOCHS = 2;
const SETTLE_S = 0.5; // filter transient to skip at the start of a window

export const FEATURES = [
  { key: 'spindle', label: 'Spindles', color: '#7c3aed' },
  { key: 'alpha', label: 'Steady alpha', color: '#c2410c' },
  { key: 'theta', label: 'Theta hump', color: '#0a7f84' },
  { key: 'fast', label: 'Fast activity', color: '#a3145f' },
  { key: 'burst', label: 'Bursts', color: '#1f2937' },
];

export const FEATURE_KEYS = FEATURES.map((f) => f.key);

/** one biquad band-pass (RBJ, constant skirt gain), applied forwards */
export function bandpass(x, f0, bw) {
  const w0 = (2 * Math.PI * f0) / FS;
  const q = f0 / bw;
  const alpha = Math.sin(w0) / (2 * q);
  const cos = Math.cos(w0);
  const a0 = 1 + alpha;
  const b = [alpha / a0, 0, -alpha / a0];
  const a = [(-2 * cos) / a0, (1 - alpha) / a0];
  const out = new Float32Array(x.length);
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
    x2 = x1; x1 = x[i];
    y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}

/** rectified and smoothed, 0.12 s, which follows a spindle but not a cycle */
export function envelope(x) {
  const k = 1 - Math.exp(-1 / (0.12 * FS));
  const out = new Float32Array(x.length);
  let e = 0;
  for (let i = 0; i < x.length; i++) {
    e += (Math.abs(x[i]) - e) * k;
    out[i] = e;
  }
  return out;
}

const quantile = (xs, q) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
};

/**
 * How a rhythm comes and goes over the window. Spindles arrive in bursts a few
 * seconds apart with near silence between them, so their envelope has a rhythm
 * of its own at a fraction of a hertz; a propofol alpha wobbles at random and
 * never stops. `pulsing` is the share of the envelope's own variance that sits
 * at 0.08 to 0.5 Hz, which is the burst rate, and it is the only way to tell
 * the two apart without asking the model what it is running.
 */
export function envelopeShape(x, f0, bw) {
  const e = envelope(bandpass(x, f0, bw)).subarray(Math.round(SETTLE_S * FS));
  const hi = quantile(e, 0.9);
  if (!(hi > 0) || e.length < 4 * FS) return { depth: 0, pulsing: 0 };
  const spec = psd(e, FS);
  const total = bandPower(spec, 0.02, 3);
  return {
    depth: (hi - quantile(e, 0.1)) / hi,
    pulsing: total > 0 ? bandPower(spec, 0.08, 0.5) / total : 0,
  };
}

/** peak frequency and its power inside a range, from a measured spectrum */
export function peak(spec, lo, hi) {
  const { df, power } = spec;
  let best = lo;
  let bestP = -Infinity;
  for (let k = Math.ceil(lo / df); k * df <= hi && k < power.length; k++) {
    if (power[k] > bestP) {
      bestP = power[k];
      best = k * df;
    }
  }
  return { hz: best, power: Math.max(bestP, 0) };
}

/** lowest power between two frequencies, for asking if a hump is separate */
function valley(spec, lo, hi) {
  const { df, power } = spec;
  let worst = Infinity;
  for (let k = Math.ceil(lo / df); k * df <= hi && k < power.length; k++) {
    worst = Math.min(worst, power[k]);
  }
  return Number.isFinite(worst) ? worst : 0;
}

const at = (spec, hz) => spec.power[Math.round(hz / spec.df)] ?? 0;
const db = (a, b) => 10 * Math.log10(Math.max(a, 1e-9) / Math.max(b, 1e-9));

// thresholds. all hand-set by running the simulator's own states and drugs and
// looking at where the two populations sit, not fitted to anything.
const T = {
  alphaShare: 0.10, // of 1-45 Hz power
  alphaProminence: 14, // dB above the floor between 15 and 25 Hz
  spindleHz: 11.5,
  spindlePulsing: 0.42, // share of the envelope's own variance at the burst rate
  thetaShare: 0.1,
  thetaProminence: 4, // dB, on both sides: a hump, not a shoulder
  fastShare: 0.03,
  slowShare: 0.3, // fast activity is only worth marking on a slow background
  muscleRatio: 8, // 20-45 Hz over 50-110 Hz, which is muscle and not eeg
};

/**
 * What one epoch looks like. `spec` is the averaged spectrum the monitor just
 * measured, `x` ten seconds of the same samples, `flat` whether the epoch was
 * suppressed, `artifact` whether it was rejected. A rejected epoch argues for
 * nothing, bursts included: a blink is not a flat stretch. Returns a candidate
 * per feature with the evidence that argued for it, so a learner can be shown
 * why a label appeared and can disagree with it.
 */
export function readEpoch(spec, x, { flat = false, artifact = false } = {}) {
  const quiet = flat || artifact;
  const broad = bandPower(spec, 1, 45);
  const shareOf = (lo, hi) => (broad > 0 ? bandPower(spec, lo, hi) / broad : 0);
  const a = peak(spec, 8, 15);
  const th = peak(spec, 4, 8);
  const { depth, pulsing } = envelopeShape(x, Math.min(14, Math.max(9, a.hz)), 3);

  const rhythm = !quiet
    && shareOf(8, 15) > T.alphaShare
    && db(a.power, valley(spec, 15, 25)) > T.alphaProminence;
  const spindling = rhythm && a.hz >= T.spindleHz && pulsing >= T.spindlePulsing;
  // a hump has to fall away on both sides; the shoulder of a big slow peak
  // does not count, which is what keeps this off an ordinary propofol trace
  const hump = db(th.power, at(spec, Math.max(2, th.hz - 1.5))) > T.thetaProminence
    && db(th.power, valley(spec, th.hz + 0.25, Math.max(th.hz + 0.5, a.hz - 0.5)))
      > T.thetaProminence;

  return {
    spindle: {
      on: spindling,
      hz: a.hz,
      evidence: `${a.hz.toFixed(1)} Hz, coming and going in bursts a few seconds apart`,
    },
    alpha: {
      on: rhythm && !spindling,
      hz: a.hz,
      evidence: `${a.hz.toFixed(1)} Hz, running continuously, varying by ${Math.round(100 * depth)}%`,
    },
    theta: {
      hz: th.hz,
      // only worth marking under an anesthetic rhythm: awake, the blinks and
      // the muscle leave a bump in the same place and it means nothing
      on: rhythm && shareOf(4, 8) > T.thetaShare && hump,
      evidence: `a separate hump at ${th.hz.toFixed(1)} Hz, below the alpha`,
    },
    fast: {
      // muscle lives above 50 Hz where this eeg does not, so it can be ruled out
      on: !quiet && shareOf(20, 45) > T.fastShare && shareOf(0.5, 4) > T.slowShare
        && bandPower(spec, 20, 45) > T.muscleRatio * bandPower(spec, 50, 110),
      evidence: `${(100 * shareOf(20, 45)).toFixed(0)}% of the power above 20 Hz, on a slow background, with no muscle above 50 Hz`,
    },
    burst: {
      on: flat && !artifact,
      evidence: 'flat stretches between bursts, not a wave',
    },
  };
}

/**
 * Holds a feature on for a couple of epochs before showing it and before
 * dropping it, so labels do not blink column by column.
 */
export class FeatureDetector {
  constructor() {
    this.state = Object.fromEntries(FEATURE_KEYS.map((k) => [k, {
      key: k, on: false, run: 0, since: 0, evidence: '', hz: null,
    }]));
  }

  /** returns the features on now, each with when it started and why */
  push(spec, x, epoch, t) {
    const read = readEpoch(spec, x, epoch);
    for (const key of FEATURE_KEYS) {
      const s = this.state[key];
      const { on, evidence, hz } = read[key];
      s.run = on === s.wanted ? s.run + 1 : 1;
      s.wanted = on;
      if (on) {
        s.evidence = evidence;
        s.hz = hz;
      }
      if (on && !s.on && s.run >= ON_EPOCHS) {
        s.on = true;
        s.since = t;
      } else if (!on && s.on && s.run >= OFF_EPOCHS) {
        s.on = false;
      }
    }
    return this.active();
  }

  active() {
    return FEATURE_KEYS.map((k) => this.state[k]).filter((s) => s.on);
  }
}
