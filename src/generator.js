// signal generator. no dom and no clock: params in, samples out.
//
// each band is gaussian noise passed through two one-pole low-pass filters at
// baseband, then shifted up to the band's centre frequency. compared with
// summing fixed sines this gives a waxing, waning trace and a smooth hump in
// the spectrum, and amplitude or frequency can change mid-stream without a
// click. power falls as 1/f^4 away from the centre, so bands barely leak.
//
// every sample is an exact sum: channel = 6 bands + background + emg + blink.
import { BAND_KEYS, resolveParams } from './params.js';

export const FS = 250;
export const CHANNELS = ['L1', 'R1', 'L2', 'R2'];
export const COMPONENTS = [...BAND_KEYS, 'background', 'emg', 'blink'];

const N_CH = CHANNELS.length;
const N_BANDS = BAND_KEYS.length;
const LEFT = [true, false, true, false];
// share of each band's power common to all four frontal channels
const SHARED = 0.7;
const BLINK_GAIN = [1, 1, 0.45, 0.45];
const EMG_UV = 12;
// half-power width of two cascaded poles relative to one pole's corner
const TWO_POLE = Math.sqrt(Math.SQRT2 - 1);
const SUPPRESSED_GAIN = 0.03;
const SLOW = BAND_KEYS.indexOf('slow');
const ALPHA = BAND_KEYS.indexOf('alpha');
// mean of tanh(u)^2 for a standard normal u, to hold alpha's rms while coupled
const TANH_SQ = 0.3943;

/** seeded uniform rng (mulberry32), so runs and tests repeat exactly */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNormal(rng) {
  let spare = null;
  return () => {
    if (spare !== null) {
      const x = spare;
      spare = null;
      return x;
    }
    const r = Math.sqrt(-2 * Math.log(1 - rng()));
    const a = 2 * Math.PI * rng();
    spare = r * Math.sin(a);
    return r * Math.cos(a);
  };
}

export class EegGenerator {
  constructor({ seed = 1 } = {}) {
    this.rng = makeRng(seed);
    this.normal = makeNormal(this.rng);
    // [band][source], source 0 is shared, 1-4 are per channel.
    // four numbers each: re and im of filter stage 1, then stage 2
    this.osc = Array.from({ length: N_BANDS }, () => new Float64Array(4 * (N_CH + 1)));
    this.phase = new Float64Array(N_BANDS);
    this.amp = null;
    this.coupling = null;
    this.bg = new Float64Array(N_CH + 1);
    this.emgState = new Float64Array(2 * N_CH);
    this.gate = 1;
    this.suppressed = false;
    this.flatSamples = 0; // running count of samples made while suppressed
    this.episode = { progress: 0, scale: 1 };
    this.spindle = { age: 10, next: 2, length: 1 };
    this.blink = { age: 1, size: 0 };
  }

  /**
   * advance n samples with params held constant.
   * returns comps[component][channel] and channels[channel], Float32Arrays
   */
  step(params, n) {
    const p = resolveParams(params);
    const comps = COMPONENTS.map(() => CHANNELS.map(() => new Float32Array(n)));
    const channels = CHANNELS.map(() => new Float32Array(n));
    const { normal, rng } = this;
    const dt = 1 / FS;
    const wShared = Math.sqrt(SHARED);
    const wOwn = Math.sqrt(1 - SHARED);
    const side = LEFT.map((left) => Math.min(1, left ? 1 + p.asym : 1 - p.asym));

    const bands = BAND_KEYS.map((key) => {
      const b = p.bands[key];
      const rho = Math.exp((-2 * Math.PI * (b.bw / TWO_POLE)) / FS);
      return {
        amp: b.amp,
        rho,
        dphi: (2 * Math.PI * b.freq) / FS,
        // stationary sd of the second stage, so amp is true rms
        norm: Math.sqrt((1 - rho * rho) ** 3 / (1 + rho * rho)),
      };
    });
    if (!this.amp) this.amp = bands.map((b) => b.amp);
    this.coupling ??= p.coupling;
    // amplitude eases over about 0.2 s
    const ease = 1 - Math.exp(-dt / 0.2);
    // 1 Hz corner: flat below it, 1/f^2 power above
    const bgRho = Math.exp((-2 * Math.PI * 1) / FS);
    const bgDrive = Math.sqrt(1 - bgRho * bgRho);

    const slow = new Float64Array(N_CH); // each channel's slow wave, unit rms

    for (let i = 0; i < n; i++) {
      const gate = this.#stepSuppression(p.suppression, dt);
      if (this.suppressed) this.flatSamples += 1;
      const spindle = 1 - p.spindle * (1 - this.#stepSpindle(dt));

      this.coupling += (p.coupling - this.coupling) * ease;
      const held = Math.sqrt(1 + TANH_SQ * this.coupling ** 2);

      for (let b = 0; b < N_BANDS; b++) {
        const { rho, dphi, norm, amp } = bands[b];
        this.amp[b] += (amp - this.amp[b]) * ease;
        this.phase[b] = (this.phase[b] + dphi) % (2 * Math.PI);
        const c = Math.cos(this.phase[b]);
        const s = Math.sin(this.phase[b]);
        const z = this.osc[b];
        const gain = this.amp[b] * norm * gate * (b === ALPHA ? spindle : 1);
        let shared = 0;
        for (let k = 0; k <= N_CH; k++) {
          const j = 4 * k;
          z[j] = rho * z[j] + normal();
          z[j + 1] = rho * z[j + 1] + normal();
          z[j + 2] = rho * z[j + 2] + z[j];
          z[j + 3] = rho * z[j + 3] + z[j + 1];
          const x = z[j + 2] * c - z[j + 3] * s;
          if (k === 0) shared = wShared * x;
          else {
            const wave = shared + wOwn * x;
            // slow comes before alpha in BAND_KEYS, so this is the same sample.
            // read before its amplitude: a muted slow wave still sets the timing
            if (b === SLOW) slow[k - 1] = wave * norm;
            const ride = b === ALPHA
              ? (1 + this.coupling * Math.tanh(slow[k - 1])) / held : 1;
            comps[b][k - 1][i] = gain * ride * side[k - 1] * wave;
          }
        }
      }

      const blink = this.#stepBlink(p.blink, dt, rng);
      this.bg[0] = bgRho * this.bg[0] + bgDrive * normal();
      for (let ch = 0; ch < N_CH; ch++) {
        this.bg[ch + 1] = bgRho * this.bg[ch + 1] + bgDrive * normal();
        const bg = wShared * this.bg[0] + wOwn * this.bg[ch + 1];
        // 0.3 µV of white amplifier noise is never suppressed
        comps[N_BANDS][ch][i] = p.background * gate * side[ch] * bg + 0.3 * normal();

        // emg: white noise less two low-pass stages leaves mostly > 25 Hz
        const e = this.emgState;
        const w = normal();
        e[2 * ch] += 0.47 * (w - e[2 * ch]);
        const hp = w - e[2 * ch];
        e[2 * ch + 1] += 0.47 * (hp - e[2 * ch + 1]);
        comps[N_BANDS + 1][ch][i] = p.emg * EMG_UV * 1.6 * (hp - e[2 * ch + 1]);

        comps[N_BANDS + 2][ch][i] = blink * BLINK_GAIN[ch];
      }
    }

    // sum the stored float32 values so the decomposition adds up exactly
    for (let ch = 0; ch < N_CH; ch++) {
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let c = 0; c < comps.length; c++) sum += comps[c][ch][i];
        channels[ch][i] = sum;
      }
    }
    return { comps, channels };
  }

  // alternates burst and suppression so the long-run suppressed share is p.
  // progress runs at 1 / mean length, so a change in p acts at once.
  #stepSuppression(p, dt) {
    const e = this.episode;
    const flat = 2 + 8 * p * p;
    const mean = this.suppressed ? flat : (flat * (1 - p)) / Math.max(p, 1e-6);
    if (p >= 0.98) this.suppressed = true;
    else if (p <= 0.005) this.suppressed = false;
    else {
      e.progress += dt / (mean * e.scale);
      if (e.progress >= 1) {
        this.suppressed = !this.suppressed;
        e.progress = 0;
        e.scale = 0.6 + 0.8 * this.rng();
      }
    }
    const target = this.suppressed ? SUPPRESSED_GAIN : 1;
    this.gate += (target - this.gate) * (1 - Math.exp(-dt / 0.05));
    return this.gate;
  }

  // spindles of 0.6-1.4 s, one every 3-7 s; returns 0-1
  #stepSpindle(dt) {
    const s = this.spindle;
    s.age += dt;
    if (s.age > s.length + s.next) {
      s.age = 0;
      s.length = 0.6 + 0.8 * this.rng();
      s.next = 3 + 4 * this.rng();
    }
    return s.age < s.length ? Math.sin((Math.PI * s.age) / s.length) ** 2 : 0;
  }

  // 0.35 s raised-cosine deflections, about 8 a minute at blink = 1
  #stepBlink(rate, dt, rng) {
    const b = this.blink;
    b.age += dt;
    if (b.age > 0.5 && rng() < rate * 0.13 * dt) {
      b.age = 0;
      b.size = 170 + 80 * rng();
    }
    return b.age < 0.35 ? 0.5 * b.size * (1 - Math.cos((2 * Math.PI * b.age) / 0.35)) : 0;
  }
}
