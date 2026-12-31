// numbers on the monitor, all measured from the generated samples and never
// read from the params, so the index can be fooled the way a real one is.
import { FS } from './generator.js';
import { psd, bandPower, spectralEdge, toDb } from './spectrum.js';

export const EPOCH_S = 1.2; // the spectrogram's update interval in the manual
export const WINDOW_S = 4;
export const ARTIFACT_UV = 140; // above large slow waves, below blinks. hand-set
export const FLAT_UV = 5;
export const FLAT_S = 0.5;
const SR_WINDOW_S = 60;
const INDEX_EPOCHS = 10;

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// How much muscle it takes before muscle stops limiting the index, as EMG%,
// and how high the index can read with none at all. Hand-set: the awake preset
// measures about 43% EMG, so an ordinary awake patient is well clear of the
// limit, and the floor sits just above the 44-47 that Schuller 2015 measured
// on BIS in awake volunteers paralysed with rocuronium or suxamethonium.
export const MUSCLE_REF = 25;
export const NO_MUSCLE_CEILING = 47;

/**
 * simulated index, 0-100. NOT the PSi algorithm, which is proprietary.
 * a logistic curve on how much 20-45 Hz power there is relative to 0.5-14 Hz,
 * scaled down by suppression. constants are hand-set so the awake preset reads
 * above 80 and surgical depth reads 25-50.
 *
 * muscleFactor, 0 to 1, is the second term, and it only ever holds the number
 * down: with no muscle the index cannot read above NO_MUSCLE_CEILING however
 * fast the eeg is. That is a deliberate flaw, not an accident. Every device
 * that has been tested this way needs muscle to report an awake patient as
 * awake (BIS: Schuller 2015; Entropy: Schuller 2023; Conox: Schuller 2025), so
 * a monitor simulator that reports awake paralysis correctly would be teaching
 * residents something no monitor does. An anaesthetised patient has no muscle
 * either, so the limit never bites at depth, where the logistic is already
 * below the ceiling; see docs/decisions.md D-23.
 */
export function simulatedIndex(ratioDb, suppressionRatio, muscleFactor = 1) {
  const arousal = 100 / (1 + Math.exp(-0.14 * (ratioDb + 19.5)));
  const ceiling = NO_MUSCLE_CEILING + (100 - NO_MUSCLE_CEILING) * muscleFactor;
  return Math.min(arousal, ceiling) * (1 - suppressionRatio);
}

/** counts samples inside flat runs (< 5 µV for at least 0.5 s) */
class FlatDetector {
  run = 0;

  push(x) {
    const need = FLAT_S * FS;
    let flat = 0;
    for (const v of x) {
      this.run = Math.abs(v) < FLAT_UV ? this.run + 1 : 0;
      if (this.run === need) flat += need; // credit the run's start too
      else if (this.run > need) flat += 1;
    }
    return flat;
  }
}

export class Metrics {
  constructor() {
    this.flat = [new FlatDetector(), new FlatDetector()];
    this.epochs = []; // recent { flat, artifact, left, right }
    this.ratios = [];
    this.muscles = [];
    this.index = NaN;
  }

  /**
   * windows: last WINDOW_S of each channel, ending with the new epoch.
   * flatKnown: suppressed samples in the new epoch, passed only when waves
   * have been switched off by hand. amplitude cannot then tell suppression
   * from a missing wave, so the generator's own burst state is used instead.
   */
  push(windows, flatKnown = null) {
    const nNew = Math.round(EPOCH_S * FS);
    const fresh = windows.map((w) => w.subarray(Math.max(0, w.length - nNew)));
    const artifact = fresh.some((w) => w.some((v) => Math.abs(v) > ARTIFACT_UV));
    const dirty = windows.some((w) => w.some((v) => Math.abs(v) > ARTIFACT_UV));

    const specs = windows.map((w) => psd(w, FS));
    const average = (a, b) => ({
      df: a.df,
      power: a.power.map((v, k) => (v + b.power[k]) / 2),
    });
    const left = average(specs[0], specs[2]);
    const right = average(specs[1], specs[3]);
    const both = average(left, right);

    const measured = (this.flat[0].push(fresh[0]) + this.flat[1].push(fresh[1])) / 2;
    const flat = flatKnown ?? measured;
    this.epochs.push({
      flat,
      artifact,
      left: bandPower(left, 0.5, 30),
      right: bandPower(right, 0.5, 30),
    });
    if (this.epochs.length > SR_WINDOW_S / EPOCH_S) this.epochs.shift();

    const n = this.epochs.length;
    const total = (key) => this.epochs.reduce((s, e) => s + Number(e[key]), 0);
    const sr = Math.min(1, total('flat') / (n * nNew));

    // hold the last index through artifact and flat line, as neither has a
    // meaningful frequency content
    const isFlat = flat > 0.5 * nNew;
    // a blink is slow and large, so left in the window it drags the spectral
    // edge from about 25 Hz to 5 and an awake patient looks deep
    const noEdge = isFlat || dirty;
    // 50-110 Hz holds muscle and almost no simulated eeg
    const muscle = Math.sqrt(bandPower(both, 50, 110));
    const emgPct = 100 * Math.min(1, Math.max(0, (muscle - 0.6) / 5));
    if (!dirty && !isFlat) {
      this.ratios.push(toDb(bandPower(both, 20, 45)) - toDb(bandPower(both, 0.5, 14)));
      if (this.ratios.length > INDEX_EPOCHS) this.ratios.shift();
      // the muscle term is read over the same epochs as the ratio, so a jaw
      // clench and the index move together rather than a beat apart
      this.muscles.push(emgPct);
      if (this.muscles.length > INDEX_EPOCHS) this.muscles.shift();
    }
    if (this.ratios.length) {
      this.index = simulatedIndex(
        median(this.ratios),
        sr,
        Math.min(1, median(this.muscles) / MUSCLE_REF),
      );
    } else if (sr > 0.5) this.index = 0;

    const recent = this.epochs.slice(-25);
    const l = recent.reduce((s, e) => s + e.left, 0);
    const r = recent.reduce((s, e) => s + e.right, 0);

    return {
      index: this.index,
      emg: emgPct,
      sr: 100 * sr,
      artf: (100 * total('artifact')) / n,
      sefl: noEdge ? NaN : spectralEdge(left),
      sefr: noEdge ? NaN : spectralEdge(right),
      asym: l + r > 0 ? (100 * (l - r)) / (l + r) : 0,
      artifact,
      dirty, // artifact anywhere in the window, not only in the new epoch
      flat: isFlat,
      left,
      right,
    };
  }
}
