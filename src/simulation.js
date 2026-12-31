// ties a source, the generator and the metrics to one simulated clock.
import { BAND_KEYS, resolveParams } from './params.js';
import { FS, CHANNELS, COMPONENTS, EegGenerator } from './generator.js';
import { Metrics, EPOCH_S, WINDOW_S } from './metrics.js';
import { FeatureDetector } from './features.js';
import { BisTrend } from './bis.js';

const BLOCK = 25; // params are refreshed every 0.1 s
const EPOCH_N = Math.round(EPOCH_S * FS);
const WINDOW_N = Math.round(WINDOW_S * FS);
// how far back the samples go: as wide as the spectrogram opens, so anything on it
// can be looked at. costs 2.4 MB a minute, nearly all of it the separate waves
export const KEEP_S = 600;
const MAX_EPOCHS = 7200 / EPOCH_S; // 2 h, as on the monitor
export const DSA_HZ = 40;

export class Simulation {
  /** keepS: seconds of samples to keep, a multiple of 0.1 */
  constructor({ source, seed = 1, keepS = KEEP_S } = {}) {
    this.ringN = Math.round(keepS * FS);
    this.source = source;
    this.generator = new EegGenerator({ seed });
    this.metrics = new Metrics();
    this.detector = new FeatureDetector();
    this.bis = new BisTrend();
    this.features = []; // patterns measured in the newest epoch
    this.n = 0; // samples made so far
    this.debt = 0;
    this.channels = CHANNELS.map(() => new Float32Array(this.ringN));
    this.comps = COMPONENTS.map(() => CHANNELS.map(() => new Float32Array(this.ringN)));
    this.epochs = [];
    this.epochCount = 0;
    this.flatSeen = 0;
    this.overrides = {}; // band -> { amp?, freq? }, set by the sliders
    this.scalars = {}; // suppression and friends, when set by hand
    this.muted = new Set();
    this.params = this.#resolve();
  }

  get t() {
    return this.n / FS;
  }

  /** the first sample still kept */
  get oldest() {
    return Math.max(0, this.n - this.ringN);
  }

  setSource(source) {
    this.source = source;
  }

  /** params in force now: source, then slider overrides, then muted bands */
  #resolve() {
    const p = resolveParams(this.source.at(this.t));
    for (const key of BAND_KEYS) {
      Object.assign(p.bands[key], this.overrides[key]);
    }
    Object.assign(p, this.scalars);
    this.unmuted = resolveParams(p);
    for (const key of BAND_KEYS) {
      if (this.muted.has(key)) p.bands[key].amp = 0;
    }
    return resolveParams(p);
  }

  refresh() {
    this.params = this.#resolve();
  }

  advance(seconds) {
    this.debt += seconds * FS;
    while (this.debt >= BLOCK) {
      this.debt -= BLOCK;
      this.params = this.#resolve();
      const { comps, channels } = this.generator.step(this.params, BLOCK);
      const at = this.n % this.ringN; // ringN is a multiple of BLOCK, so no wrap
      channels.forEach((x, ch) => this.channels[ch].set(x, at));
      comps.forEach((c, k) => c.forEach((x, ch) => this.comps[k][ch].set(x, at)));
      this.n += BLOCK;
      if (this.n % EPOCH_N === 0 && this.n >= WINDOW_N) this.#closeEpoch();
    }
  }

  #closeEpoch() {
    const flat = this.generator.flatSamples - this.flatSeen;
    this.flatSeen = this.generator.flatSamples;
    const windows = this.channels.map((_, ch) => this.recent(ch, WINDOW_N));
    const m = this.metrics.push(
      windows,
      this.muted.size ? Math.min(flat, EPOCH_N) : null,
    );
    // the detectors read the same window the monitor just measured, averaged
    // over the four channels, and the spectrum that came out of it
    // twenty seconds of one channel, because telling a spindle from a steady
    // alpha means seeing the gaps between bursts, which are longer than one
    // analysis window. one channel, not an average: averaging four channels
    // would cancel the muscle and blinks that a detector has to cope with.
    const shape = Math.min(20 * FS, this.n);
    const spec = {
      df: m.left.df,
      power: m.left.power.map((v, k) => (v + m.right.power[k]) / 2),
    };
    this.features = this.detector.push(
      spec, this.recent(0, shape), m, this.t,
    );
    const keep = Math.ceil(DSA_HZ / m.left.df) + 1;
    this.epochs.push({
      ...m,
      t: this.t,
      marks: this.features.map((f) => f.key),
      df: m.left.df,
      left: Float32Array.from(m.left.power.subarray(0, keep)),
      right: Float32Array.from(m.right.power.subarray(0, keep)),
    });
    this.epochs.at(-1).bis = this.bis.push(m.index, m.emg);
    this.epochCount += 1;
    if (this.epochs.length > MAX_EPOCHS) this.epochs.shift();
  }

  /** copy n samples ending at sample `end` from a ring; missing ones are 0 */
  #read(ring, n, end = this.n) {
    const out = new Float32Array(n);
    for (let i = Math.max(0, this.oldest - (end - n)); i < n; i++) {
      out[i] = ring[(end - n + i) % this.ringN];
    }
    return out;
  }

  recent(ch, n, end) {
    return this.#read(this.channels[ch], n, end);
  }

  recentComponent(key, ch, n, end) {
    return this.#read(this.comps[COMPONENTS.indexOf(key)][ch], n, end);
  }
}
