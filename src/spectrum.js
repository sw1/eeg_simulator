// multitaper spectrum with sine tapers: like a hann-windowed fft but averaged
// over orthogonal windows, so a single 4 s epoch is less speckled.
const cache = new Map();

function plan(n, tapers) {
  const id = `${n}/${tapers}`;
  if (cache.has(id)) return cache.get(id);
  let size = 1;
  while (size < n) size *= 2;
  const windows = Array.from({ length: tapers }, (_, k) =>
    Float64Array.from({ length: n }, (_, i) =>
      Math.sqrt(2 / (n + 1)) * Math.sin((Math.PI * (k + 1) * (i + 1)) / (n + 1))));
  const made = { size, windows };
  cache.set(id, made);
  return made;
}

/** in-place radix-2 fft; length must be a power of 2 */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len *= 2) {
    const half = len / 2;
    for (let k = 0; k < half; k++) {
      const a = (-2 * Math.PI * k) / len;
      const wr = Math.cos(a);
      const wi = Math.sin(a);
      for (let i = k; i < n; i += len) {
        const j = i + half;
        const xr = re[j] * wr - im[j] * wi;
        const xi = re[j] * wi + im[j] * wr;
        re[j] = re[i] - xr;
        im[j] = im[i] - xi;
        re[i] += xr;
        im[i] += xi;
      }
    }
  }
}

/** one-sided power spectral density, µV²/Hz. integrates to the variance */
export function psd(x, fs, tapers = 3) {
  const n = x.length;
  const { size, windows } = plan(n, tapers);
  let mean = 0;
  for (let i = 0; i < n; i++) mean += x[i] / n;
  const power = new Float64Array(size / 2 + 1);
  for (const w of windows) {
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < n; i++) re[i] = (x[i] - mean) * w[i];
    fft(re, im);
    for (let k = 0; k < power.length; k++) {
      const sides = k === 0 || k === size / 2 ? 1 : 2;
      power[k] += (sides * (re[k] * re[k] + im[k] * im[k])) / (fs * windows.length);
    }
  }
  return { df: fs / size, power };
}

/** power in [lo, hi) Hz, µV² */
export function bandPower({ df, power }, lo, hi) {
  let sum = 0;
  for (let k = Math.ceil(lo / df); k * df < hi && k < power.length; k++) sum += power[k] * df;
  return sum;
}

/** frequency below which `share` of the 0.5-30 Hz power lies */
export function spectralEdge(spec, share = 0.95, lo = 0.5, hi = 30) {
  const { df, power } = spec;
  const target = share * bandPower(spec, lo, hi);
  if (!(target > 0)) return NaN;
  let sum = 0;
  for (let k = Math.ceil(lo / df); k * df < hi; k++) {
    sum += power[k] * df;
    if (sum >= target) return k * df;
  }
  return hi;
}

export const toDb = (x) => 10 * Math.log10(Math.max(x, 1e-6));
