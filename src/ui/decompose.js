// the teaching half: one trace per band, their sum, and the sum's spectrum
import { BANDS } from '../params.js';
import { FS } from '../generator.js';
import { headings } from '../heading.js';
import { psd, toDb } from '../spectrum.js';
import { fit, FONT } from './canvas.js';
import { FEATURES } from '../features.js';
import { RIDE } from '../closeup.js';

export const COLORS = {
  slow: '#5b3f9e',
  delta: '#1f5fc4',
  theta: '#0a7f84',
  alpha: '#c2410c',
  beta: '#a3145f',
  gamma: '#6b5a00',
  noise: '#5d6b70',
};
const INK = '#16242b';
// which row a detected pattern belongs on. only the patterns that live in one
// band get a flag: fast activity is spread over beta, gamma and muscle, and
// bursts gate every row at once, so pointing at a single row would mislead.
const ROW_OF = { spindle: 'alpha', alpha: 'alpha', theta: 'theta' };
const SCALES = [1.35, 2, 3, 4.5]; // µV per pixel, shared by every row
const GREEK = { delta: 'δ', theta: 'θ', alpha: 'α', beta: 'β', gamma: 'γ' };
const DB = [-20, 30];
const HZ = 45;
const $ = (id) => document.getElementById(id);

export class Decomposition {
  constructor(sim) {
    this.sim = sim;
    this.channel = 0;
    this.span = 4;
    this.magnify = false;
    this.avg = null;
    this.kept = null;
    this.lastSpec = -1;
    this.controls = {};
    this.#build();
  }

  #build() {
    const rows = $('rows');
    for (const band of BANDS) {
      const { key, label, lo, hi, max } = band;
      const row = document.createElement('div');
      row.className = 'row';
      row.style.setProperty('--c', COLORS[key]);
      row.innerHTML = `
        <label class="name"><input type="checkbox" id="on-${key}" checked>
          <span>${label}<small>${lo} to ${hi} Hz</small></span></label>
        <canvas role="img" aria-label="${label} wave"></canvas>
        <div class="sliders">
          <label><span>Amount</span><input type="range" id="amp-${key}" min="0" max="${max}" step="0.1"
            aria-label="${label} amplitude"><output></output></label>
          <label><span>Frequency</span><input type="range" id="freq-${key}" min="${lo}" max="${hi}" step="0.05"
            aria-label="${label} centre frequency"><output></output></label>
        </div>`;
      rows.append(row);
      const [amp, freq] = row.querySelectorAll('.sliders input');
      const on = row.querySelector('.name input');
      this.controls[key] = { row, canvas: row.querySelector('canvas'), amp, freq, on };
      for (const [field, input] of [['amp', amp], ['freq', freq]]) {
        input.addEventListener('input', () => {
          (this.sim.overrides[key] ??= {})[field] = Number(input.value);
          this.sync();
        });
      }
      on.addEventListener('change', () => {
        if (on.checked) this.sim.muted.delete(key);
        else this.sim.muted.add(key);
        this.sync();
      });
    }
    const extra = (cls, label, sub, text) => {
      const row = document.createElement('div');
      row.className = `row ${cls}`;
      row.innerHTML = `<div class="name"><span>${label}<small>${sub}</small></span></div>
        <canvas role="img" aria-label="${label}"></canvas><p>${text}</p>`;
      rows.append(row);
      return row.querySelector('canvas');
    };
    // suppression is a gate on the whole signal, not a wave, so it gets a
    // single slider next to the buttons rather than a row of its own
    this.supp = $('supp');
    this.supp.addEventListener('input', () => {
      this.sim.scalars.suppression = Number(this.supp.value) / 100;
      this.sync();
    });
    // timing, not amount: the alpha row keeps its size and its place in the spectrum
    this.ride = [...$('ride').children];
    for (const b of this.ride) {
      b.addEventListener('click', () => {
        const way = Number(b.dataset.ride);
        if (way) this.sim.scalars.coupling = way * RIDE;
        else delete this.sim.scalars.coupling;
        this.sync();
      });
    }
    this.noise = extra('', 'The rest', '1/f noise, EMG, blinks',
      'Always present, so the rows add up to the trace exactly.');
    this.sum = extra('sum', '= Sum', 'what the monitor shows',
      'The same samples as this channel on the monitor. Uncheck a wave to see what it was contributing.');
  }

  /** shade a slider's track from where it is to where it is heading. a slider
   *  held by hand is going nowhere, so it gets no shading */
  #shade(input, to, held) {
    const lo = Number(input.min);
    const range = Number(input.max) - lo;
    const share = (v) => Math.min(1, Math.max(0, (v - lo) / range));
    const at = share(Number(input.value));
    const end = held ? at : share(to);
    const moving = Math.abs(end - at) > 0.01;
    input.classList.toggle('moving', moving);
    input.style.setProperty('--at', at);
    input.style.setProperty('--to', moving ? end : at);
  }

  /** show the params in force; sliders follow the state until moved by hand */
  sync() {
    this.sim.refresh();
    const to = headings(this.sim.source, this.sim.t);
    for (const { key } of BANDS) {
      const c = this.controls[key];
      const b = this.sim.unmuted.bands[key];
      for (const [field, unit, digits] of [['amp', 'µV', 1], ['freq', 'Hz', key === 'slow' ? 2 : 1]]) {
        const input = c[field];
        if (document.activeElement !== input || !input.matches(':active')) input.value = b[field];
        const byHand = this.sim.overrides[key]?.[field] !== undefined;
        input.parentElement.classList.toggle('held', byHand);
        this.#shade(input, to[`${field}-${key}`], byHand);
        input.parentElement.querySelector('output').textContent = `${b[field].toFixed(digits)} ${unit}`;
      }
      c.on.checked = !this.sim.muted.has(key);
      c.row.classList.toggle('off', this.sim.muted.has(key));
    }
    const held = this.sim.scalars.suppression !== undefined;
    const supp = held ? this.sim.scalars.suppression : this.sim.unmuted.suppression;
    if (document.activeElement !== this.supp || !this.supp.matches(':active')) {
      this.supp.value = Math.round(100 * supp);
    }
    this.supp.parentElement.classList.toggle('held', held);
    this.#shade(this.supp, 100 * to.supp, held);
    $('supp-out').textContent = `${Math.round(100 * supp)}%`;

    const { coupling } = this.sim.unmuted;
    for (const b of this.ride) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.ride) === Math.sign(coupling)));
    }

    let note = '';
    if (Object.keys(this.sim.overrides).length) {
      note = 'Some sliders are set by hand and will not follow the patient state. ';
    }
    if (held) {
      note += 'Suppression is set by hand: it gates the whole signal off in episodes, '
        + 'which is why it shows as black columns and a rising SR rather than as a wave. ';
    }
    if (this.sim.scalars.coupling !== undefined) {
      note += `Alpha is set by hand to be largest ${coupling > 0 ? 'on the crests' : 'in the troughs'} of the slow wave. `
        + 'The trace changes and the spectrum does not. ';
    }
    if (this.sim.muted.size) {
      note += 'With waves switched off, the index and spectral edge describe only what is left.';
    }
    $('by-hand').textContent = note;
    $('release').disabled = !(Object.keys(this.sim.overrides).length || Object.keys(this.sim.scalars).length || this.sim.muted.size);
  }

  only(keys) {
    this.sim.muted = new Set(BANDS.map((b) => b.key).filter((k) => !keys.includes(k)));
    this.sync();
  }

  allOn() {
    this.sim.muted.clear();
    this.sync();
  }

  /** undo everything set by hand here: sliders, suppression, alpha timing, waves off */
  release() {
    this.sim.muted.clear();
    this.sim.overrides = {};
    this.sim.scalars = {};
    this.sync();
  }

  setChannel(ch) {
    this.channel = ch;
    this.avg = null;
    this.kept = null;
    this.lastSpec = -1;
  }

  /** store the current curve, or drop the stored one */
  toggleKept() {
    this.kept = this.kept ? null : this.avg?.slice() ?? null;
    return Boolean(this.kept);
  }

  draw(end) {
    const n = this.span * FS;
    // zoom out in steps so large waves fit. judged from the params, not the
    // samples, so the scale does not flicker
    const amps = BANDS.map(({ key }) => this.sim.params.bands[key].amp);
    const need = Math.max((2.6 * Math.max(...amps)) / 29, (3 * Math.hypot(...amps)) / 52);
    this.uvPerPx = SCALES.find((s) => s >= need) ?? SCALES.at(-1);
    for (const { key } of BANDS) {
      const x = this.sim.recentComponent(key, this.channel, n, end);
      this.#wave(this.controls[key].canvas, x, COLORS[key], this.magnify);
      this.#flag(this.controls[key].canvas, key);
    }
    const noise = new Float32Array(n);
    for (const key of ['background', 'emg', 'blink']) {
      this.sim.recentComponent(key, this.channel, n, end).forEach((v, i) => { noise[i] += v; });
    }
    this.#wave(this.noise, noise, COLORS.noise, this.magnify);
    this.#wave(this.sum, this.sim.recent(this.channel, n, end), INK, false, true);
    this.#spectrum();
  }

  /** name the pattern the detectors found in this band, if any. deliberately
   *  unlike the chip on the sweep: a bar and a word, no box, because this row
   *  is the recipe rather than what a monitor would hand you */
  #flag(canvas, key) {
    if (!this.labels?.on) return;
    const found = this.sim.features.filter(
      (f) => ROW_OF[f.key] === key && this.labels.show.has(f.key),
    );
    if (!found.length) return;
    // not fit(), which would clear the wave just drawn; the context keeps the
    // transform fit() set, so these are css pixels
    const g = canvas.getContext('2d');
    const h = canvas.clientHeight;
    const feature = FEATURES.find((f) => f.key === found[0].key);
    const hidden = this.labels.quiz && !this.labels.revealed.has(feature.key);
    g.fillStyle = feature.color;
    g.fillRect(0, 4, 3, h - 8);
    g.font = `600 12px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(hidden ? 'Pattern found' : feature.label, 8, 14);
  }

  #wave(canvas, x, color, magnify, bar = false) {
    const { g, w, h } = fit(canvas);
    let gain = 1;
    if (magnify) {
      const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      // steps of 1, 2, 5, 10... so the label is readable and the scale stable
      const room = ((h / 2) * this.uvPerPx) / Math.max(peak, 0.5);
      gain = [100, 50, 20, 10, 5, 2, 1].find((k) => k <= room) ?? 1;
    }
    g.strokeStyle = '#e3eae9';
    g.beginPath();
    for (let s = 1; s < this.span; s++) {
      const px = w - (s / this.span) * w;
      g.moveTo(px, 0);
      g.lineTo(px, h);
    }
    g.stroke();
    g.strokeStyle = color;
    g.lineWidth = 1.6;
    g.lineJoin = 'round';
    g.beginPath();
    x.forEach((v, i) => g.lineTo((i / (x.length - 1)) * w, h / 2 - (v * gain) / this.uvPerPx));
    g.stroke();
    g.fillStyle = INK;
    g.font = `13px ${FONT}`;
    if (gain > 1) {
      g.textAlign = 'right';
      g.fillText(`×${gain}`, w - 3, 13);
    }
    if (bar) {
      const px = 50 / this.uvPerPx;
      g.fillRect(4, h - 6 - px, 2, px);
      g.fillText('50 µV', 10, h - 6);
    }
  }

  #spectrum() {
    const { sim } = this;
    // refresh four times per simulated second, but at most once per frame
    if (sim.n >= 4 * FS && sim.n - this.lastSpec >= FS / 4) {
      const { df, power } = psd(sim.recent(this.channel, 4 * FS), FS);
      // time constant of 4 s, whatever the simulation speed
      const w = this.avg ? 1 - Math.exp(-(sim.n - this.lastSpec) / FS / 4) : 1;
      this.avg = power.map((v, k) => (this.avg ? this.avg[k] * (1 - w) + v * w : v));
      this.df = df;
      this.lastSpec = sim.n;
    }
    const { g, w, h } = fit($('spectrum'));
    const left = 40;
    const bottom = h - 38;
    const x = (hz) => left + (hz / HZ) * (w - left - 8);
    const y = (db) => 8 + ((DB[1] - Math.max(DB[0], Math.min(DB[1], db))) / (DB[1] - DB[0])) * (bottom - 8);
    g.font = `13px ${FONT}`;
    g.textAlign = 'right';
    for (let db = DB[0]; db <= DB[1]; db += 10) {
      g.fillStyle = '#e3eae9';
      g.fillRect(left, y(db), w - left - 8, 1);
      g.fillStyle = '#52646c';
      g.fillText(String(db).replace('-', '−'), left - 6, y(db) + 4);
    }
    g.textAlign = 'center';
    const narrow = w < 520;
    for (let hz = 0; hz < HZ; hz += narrow ? 10 : 5) g.fillText(hz, x(hz), bottom + 16);
    g.fillText('Hz', x(HZ) - 8, bottom + 16);
    g.textAlign = 'left';
    g.fillText('Power, dB re 1 µV²/Hz', x(16), 22);
    if (!this.avg) return;

    const curve = (p, lo, hi) => {
      for (let k = Math.max(1, Math.floor(lo / this.df)); k <= Math.ceil(hi / this.df); k++) {
        const hz = Math.min(hi, Math.max(lo, k * this.df));
        g.lineTo(x(hz), y(toDb(p[k])));
      }
    };
    for (const { key, lo, hi, label } of BANDS) {
      g.fillStyle = COLORS[key];
      g.globalAlpha = 0.8;
      g.beginPath();
      g.moveTo(x(lo), bottom);
      curve(this.avg, lo, hi);
      g.lineTo(x(hi), bottom);
      g.fill();
      g.globalAlpha = 1;
      if (key !== 'slow') {
        g.textAlign = 'center';
        g.fillText(narrow ? GREEK[key] : label, x((lo + hi) / 2), h - 4);
      }
    }
    // a caret on the peak a detector is pointing at, so the label on the
    // monitor and the hump in the spectrum are visibly the same thing
    for (const f of this.sim.features) {
      if (!this.labels?.on || !this.labels.show.has(f.key) || !f.hz) continue;
      const px = x(f.hz);
      const py = y(toDb(this.avg[Math.round(f.hz / this.df)] ?? 0)) - 10;
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(px, py + 7);
      g.lineTo(px - 5, py);
      g.lineTo(px + 5, py);
      g.fill();
      if (!(this.labels.quiz && !this.labels.revealed.has(f.key))) {
        g.textAlign = 'center';
        g.fillText(`${f.hz.toFixed(1)} Hz`, px, py - 4);
      }
    }
    if (this.kept) {
      g.strokeStyle = INK;
      g.lineWidth = 2;
      g.setLineDash([5, 4]);
      g.beginPath();
      curve(this.kept, 0.25, HZ);
      g.stroke();
      g.setLineDash([]);
    }
  }
}
