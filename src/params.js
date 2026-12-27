// the parameter interface between "what the brain is doing" and the signal
// generator. states, drugs, age and events all act by producing one of these.
//
// a source is any object with at(t) -> params, t in simulated seconds.
// omitted fields fall back to DEFAULTS; out-of-range values are clamped.

/**
 * @typedef {Object} Band
 * @property {number} amp   µV RMS
 * @property {number} freq  centre frequency, Hz
 * @property {number} bw    half-width at half power, Hz
 *
 * @typedef {Object} Params
 * @property {Record<string, Band>} bands  slow, delta, theta, alpha, beta, gamma
 * @property {number} background   µV RMS of 1/f noise
 * @property {number} spindle      0-1, how far alpha waxes and wanes; when > 0,
 *                                 alpha amp is the RMS at the top of a spindle
 * @property {number} coupling     -1 to 1, alpha size against the slow wave: above 0
 *                                 largest on the crests, below 0 in the troughs
 * @property {number} suppression  0-1, target fraction of time suppressed
 * @property {number} emg          0-1, frontalis activity
 * @property {number} blink        0-1, eye blink rate
 * @property {number} asym         -1 (right only) to 1 (left only)
 */

// edges follow eeg.docx, with delta split at 1 Hz because slow and delta
// behave differently under anesthesia. gamma stops at 45 Hz to stay below mains.
export const BANDS = [
  { key: 'slow', label: 'Slow', lo: 0.1, hi: 1, max: 40 },
  { key: 'delta', label: 'Delta', lo: 1, hi: 4, max: 40 },
  { key: 'theta', label: 'Theta', lo: 4, hi: 8, max: 25 },
  { key: 'alpha', label: 'Alpha', lo: 8, hi: 13, max: 25 },
  { key: 'beta', label: 'Beta', lo: 13, hi: 30, max: 15 },
  { key: 'gamma', label: 'Gamma', lo: 30, hi: 45, max: 15 },
];

export const BAND_KEYS = BANDS.map((b) => b.key);

export const DEFAULTS = {
  bands: {
    slow: { amp: 3, freq: 0.6, bw: 0.2 },
    delta: { amp: 3, freq: 2, bw: 0.6 },
    theta: { amp: 2.5, freq: 6, bw: 0.8 },
    alpha: { amp: 3, freq: 10, bw: 0.9 },
    beta: { amp: 4, freq: 20, bw: 3.5 },
    gamma: { amp: 2.5, freq: 36, bw: 3 },
  },
  background: 2,
  spindle: 0,
  coupling: 0,
  suppression: 0,
  emg: 0,
  blink: 0,
  asym: 0,
};

const SCALARS = {
  background: [0, 20],
  spindle: [0, 1],
  coupling: [-1, 1],
  suppression: [0, 1],
  emg: [0, 1],
  blink: [0, 1],
  asym: [-1, 1],
};

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const pick = (x, fallback) => (Number.isFinite(x) ? x : fallback);

/** fill gaps from `base` and clamp. always returns a fresh object. */
export function resolveParams(partial = {}, base = DEFAULTS) {
  const out = { bands: {} };
  for (const { key, lo, hi } of BANDS) {
    const b = base.bands[key];
    const p = partial.bands?.[key] ?? {};
    out.bands[key] = {
      amp: clamp(pick(p.amp, b.amp), 0, 100),
      freq: clamp(pick(p.freq, b.freq), lo, hi),
      bw: clamp(pick(p.bw, b.bw), 0.05, 10),
    };
  }
  for (const [key, [lo, hi]] of Object.entries(SCALARS)) {
    out[key] = clamp(pick(partial[key], base[key]), lo, hi);
  }
  return out;
}

/** linear blend of two resolved params, w = 0 gives a, w = 1 gives b */
export function mixParams(a, b, w) {
  const mix = (x, y) => x + (y - x) * w;
  const out = { bands: {} };
  for (const key of BAND_KEYS) {
    out.bands[key] = {
      amp: mix(a.bands[key].amp, b.bands[key].amp),
      freq: mix(a.bands[key].freq, b.bands[key].freq),
      bw: mix(a.bands[key].bw, b.bands[key].bw),
    };
  }
  for (const key of Object.keys(SCALARS)) out[key] = mix(a[key], b[key]);
  return out;
}
