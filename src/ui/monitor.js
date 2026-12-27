// the monitor half of the screen. layout follows the SedLine manual
// (lab-7373e, chapter 4): sweep traces, trends or gauges, then a left
// spectrogram, asymmetry strip and mirrored right spectrogram.
import { FS, CHANNELS } from '../generator.js';
import { EPOCH_S } from '../metrics.js';
import { FEATURES } from '../features.js';
import { toDb } from '../spectrum.js';
import { fit, FONT, PALETTE } from './canvas.js';

const GOLD = '#ffd21f';
const GREY = '#8d979c';
// spectrogram columns: artifact, suppression, and its tick at 0 Hz
const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];
const TICK = [60, 120, 255];
const PSI_LO = 25;
const PSI_HI = 50;
const SCREEN_MM = 170; // assumed trace width, sets what 30 mm/s looks like
const PAD_L = 30;
const PAD_R = 54;
const $ = (id) => document.getElementById(id);

export function clockText(t, seconds = true) {
  const s = Math.floor(t) + 7.5 * 3600; // every case starts at 7:30
  const h = Math.floor(s / 3600) % 24;
  const mm = String(Math.floor(s / 60) % 60).padStart(2, '0');
  const ss = seconds ? `:${String(s % 60).padStart(2, '0')}` : '';
  return `${h % 12 || 12}:${mm}${ss}`;
}

export class Monitor {
  constructor(sim) {
    this.sim = sim;
    this.settings = {
      speed: 30, // mm/s
      uvPerMm: 5,
      dbHi: 20,
      dbLo: -15,
      hzMax: 30,
      windowMin: 10,
      analog: false,
    };
    // which patterns to mark, and whether to name them straight away
    this.labels = { on: false, quiz: false, show: new Set(), revealed: new Set() };
    this.chips = []; // hit boxes for the chips drawn on the sweep
    this.off = [document.createElement('canvas'), document.createElement('canvas')];
    this.look = null; // the minute the close-up shows, { from, to } in case time
    this.drawn = '';
  }

  /** end: sample index of the newest sample shown by the sweep */
  draw(end) {
    this.#traces(end);
    const s = this.settings;
    const dpr = window.devicePixelRatio;
    const l = this.labels;
    const key = [this.sim.epochCount, this.sim.epochs.at(-1)?.t, JSON.stringify(s),
      l.on, l.quiz, [...l.show].join(','), [...l.revealed].join(','),
      this.look?.from, this.look?.to,
      $('dsa').clientWidth, dpr].join('|');
    if (key === this.drawn) return;
    this.drawn = key;
    const view = this.#visible();
    if (s.analog) this.#gauges();
    else this.#trends(view);
    this.#dsa(view);
    this.#numbers();
  }

  #visible() {
    const cols = Math.round((this.settings.windowMin * 60) / EPOCH_S);
    const epochs = this.sim.epochs.slice(-cols);
    return { cols, epochs, first: cols - epochs.length };
  }

  /** case time under a point on the spectrogram canvas, or null */
  timeAt(px) {
    const plotW = $('dsa').clientWidth - PAD_L - PAD_R;
    const { cols } = this.#visible();
    const now = this.sim.epochs.at(-1)?.t;
    const t = now - (1 - (px - PAD_L) / plotW) * cols * EPOCH_S;
    return px >= PAD_L && px <= PAD_L + plotW && t >= 0 ? t : null;
  }

  #lane(g, { cols, epochs, first }, top, plotW) {
    const show = this.labels.on ? this.labels.show : new Set();
    if (!show.size) return;
    const wide = Math.max(1, plotW / cols);
    const lanes = FEATURES.filter((f) => show.has(f.key));
    // a dark bed under the lanes, so a tick reads against a hot spectrogram
    g.fillStyle = '#000000cc';
    g.fillRect(PAD_L, top, plotW, lanes.length * 5 + 1);
    lanes.forEach((f, row) => {
      g.fillStyle = f.color;
      epochs.forEach((e, i) => {
        if (!e.marks?.includes(f.key)) return;
        g.fillRect(PAD_L + ((first + i) / cols) * plotW, top + 1 + row * 5, wide, 4);
      });
    });
  }

  #numbers() {
    const e = this.sim.epochs.at(-1);
    const show = (id, x, digits = 0) => {
      $(id).textContent = Number.isFinite(x) ? x.toFixed(digits) : '--';
    };
    show('emg', e?.emg);
    show('index', e?.index);
    show('sr', e?.sr);
    show('artf', e?.artf);
    show('sefl', e?.sefl, 1);
    show('sefr', e?.sefr, 1);
  }

  #traces(end) {
    const { g, w, h } = fit($('eeg'));
    const { speed, uvPerMm } = this.settings;
    const pxPerMm = w / SCREEN_MM;
    const pxPerSample = (speed * pxPerMm) / FS;
    const perSweep = Math.floor((w - PAD_L) / pxPerSample);
    const head = end % perSweep;
    const gap = Math.round(0.35 * FS); // erase bar ahead of the pen

    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0d141d');
    bg.addColorStop(1, '#0a1c33');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#33424f';
    g.setLineDash([2, 3]);
    g.beginPath();
    for (let k = FS; k < perSweep; k += FS) {
      const x = PAD_L + k * pxPerSample;
      g.moveTo(x, 0);
      g.lineTo(x, h);
    }
    g.stroke();
    g.setLineDash([]);

    const rowH = (h - 16) / CHANNELS.length;
    g.lineWidth = 1.2;
    g.font = `13px ${FONT}`;
    CHANNELS.forEach((name, ch) => {
      const mid = rowH * (ch + 0.5) + 2;
      const y = (v) => mid - (v / uvPerMm) * pxPerMm;
      const x = this.sim.recent(ch, perSweep, end);
      // x[i] is sample end - perSweep + i; its slot in the sweep is that mod perSweep
      const line = (from, to) => {
        g.beginPath();
        for (let slot = from; slot < to; slot++) {
          const i = slot < head ? perSweep - head + slot : slot - head;
          g.lineTo(PAD_L + slot * pxPerSample, y(x[i]));
        }
        g.stroke();
      };
      g.strokeStyle = GOLD;
      line(0, head);
      if (end >= perSweep) line(Math.min(perSweep, head + gap), perSweep);
      g.fillStyle = '#c9d0d4';
      g.fillText(name, 6, mid + 4);
    });
    this.#chips(g, w);
    $('chart-speed').textContent = `${speed} mm/sec`;
    $('sensitivity').textContent = `${uvPerMm} µV/mm`;
    this.sweepSeconds = perSweep / FS;
  }

  /** which patterns are marked right now, in the order FEATURES lists them */
  marked() {
    const { on, show } = this.labels;
    if (!on) return [];
    const active = new Map(this.sim.features.map((f) => [f.key, f]));
    return FEATURES.filter((f) => show.has(f.key) && active.has(f.key))
      .map((f) => ({ ...f, ...active.get(f.key) }));
  }

  /** one small chip per marked pattern, top right of the sweep */
  #chips(g, w) {
    this.chips = [];
    const marked = this.marked();
    if (!marked.length) return;
    g.font = `13px ${FONT}`;
    g.textAlign = 'left';
    let y = 6;
    for (const f of marked) {
      const hidden = this.labels.quiz && !this.labels.revealed.has(f.key);
      const text = hidden ? 'What is this?' : f.label;
      const width = g.measureText(text).width + 26;
      const x = w - width - 8;
      g.fillStyle = '#0b1420d9';
      g.strokeStyle = f.color;
      g.lineWidth = 1.4;
      g.beginPath();
      g.roundRect(x, y, width, 22, 5);
      g.fill();
      g.stroke();
      g.fillStyle = f.color;
      g.beginPath();
      g.arc(x + 11, y + 11, 4, 0, 2 * Math.PI);
      g.fill();
      g.fillStyle = hidden ? '#c9d0d4' : '#e8ecee';
      g.fillText(text, x + 20, y + 15);
      this.chips.push({ key: f.key, x, y, w: width, h: 22, hidden, feature: f });
      y += 26;
    }
  }

  /** the chip under a point on the sweep canvas, if any */
  chipAt(px, py) {
    return this.chips.find((c) => px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h);
  }

  #trends({ cols, epochs, first }) {
    const { g, w, h } = fit($('trends'));
    const x = (i) => PAD_L + ((first + i + 1) / cols) * (w - PAD_L - 6);
    const rows = [
      { key: 'emg', top: 6, bottom: 40, lo: 0, hi: 100 },
      { key: 'index', top: 52, bottom: 144, lo: 0, hi: 100 },
      { key: 'sr', top: 156, bottom: 190, lo: 100, hi: 0 },
    ];
    g.font = `12px ${FONT}`;
    for (const { key, top, bottom, lo, hi } of rows) {
      const y = (v) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
      g.fillStyle = GREY;
      g.textAlign = 'right';
      g.fillText(String(hi), PAD_L - 5, top + 8);
      g.fillText(String(lo), PAD_L - 5, bottom + 2);
      const points = epochs
        .map((e, i) => [x(i), e[key]])
        .filter(([, v]) => Number.isFinite(v));
      if (key === 'index') {
        g.fillText('50', PAD_L - 5, y(50) + 4);
        g.fillStyle = '#1b3320';
        g.fillRect(PAD_L, y(PSI_HI), w - PAD_L - 6, y(PSI_LO) - y(PSI_HI));
        // yellow above the band, blue below, as on the monitor
        const shade = (limit, color, beyond) => {
          g.fillStyle = color;
          for (let i = 1; i < points.length; i++) {
            const [x1, v] = points[i];
            if (!beyond(v)) continue;
            const x0 = points[i - 1][0];
            g.fillRect(x0, Math.min(y(v), y(limit)), x1 - x0 + 0.5, Math.abs(y(v) - y(limit)));
          }
        };
        shade(PSI_HI, '#9a5f0c', (v) => v > PSI_HI);
        shade(PSI_LO, '#2347a8', (v) => v < PSI_LO);
      }
      if (!points.length) continue;
      g.strokeStyle = GOLD;
      g.lineWidth = 1.5;
      g.beginPath();
      for (const [px, v] of points) g.lineTo(px, y(v));
      g.stroke();
      const [px, v] = points.at(-1);
      g.fillStyle = GOLD;
      g.beginPath();
      g.arc(px, y(v), 3.5, 0, 2 * Math.PI);
      g.fill();
    }
  }

  #gauges() {
    const { g, w } = fit($('gauges'));
    const e = this.sim.epochs.at(-1) ?? {};
    const angle = (v) => Math.PI * (1 + v / 100);
    const gauge = (cx, cy, r, value, name, size, color) => {
      const n = 12;
      for (let k = 0; k < n; k++) {
        g.strokeStyle = color((100 * (k + 0.5)) / n);
        g.lineWidth = r > 60 ? 10 : 6;
        g.beginPath();
        g.arc(cx, cy, r, angle((100 * k) / n) + 0.02, angle((100 * (k + 1)) / n) - 0.02);
        g.stroke();
      }
      const ok = Number.isFinite(value);
      if (ok) {
        const a = angle(value);
        g.strokeStyle = '#f08a24';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68);
        g.lineTo(cx + Math.cos(a) * (r + 2), cy + Math.sin(a) * (r + 2));
        g.stroke();
      }
      g.textAlign = 'center';
      g.fillStyle = GOLD;
      g.font = `${size}px ${FONT}`;
      g.fillText(ok ? value.toFixed(0) : '--', cx, cy + size * 0.1);
      g.font = `14px ${FONT}`;
      g.fillText(name, cx, cy + size * 0.1 + 24);
    };
    const white = () => '#e8ecee';
    const band = (v) => (v >= PSI_LO && v <= PSI_HI ? '#e8ecee' : '#b3261e');
    gauge(w * 0.3, 128, 96, e.index, 'PSi sim', 56, band);
    gauge(w * 0.76, 62, 46, e.emg, 'EMG %', 26, white);
    gauge(w * 0.76, 156, 46, e.sr, 'SR %', 26, white);
  }

  #dsa({ cols, epochs, first }) {
    const { g, w, h } = fit($('dsa'));
    const { dbHi, dbLo, hzMax } = this.settings;
    const plotW = w - PAD_L - PAD_R;
    const sideH = (h - 58) / 2;
    const rows = epochs.length ? Math.round(hzMax / epochs[0].df) : 1;
    const x = (i) => PAD_L + ((first + i + 0.5) / cols) * plotW;

    ['left', 'right'].forEach((side, s) => {
      const top = s === 0 ? 0 : sideH + 58;
      const img = new ImageData(cols, rows);
      epochs.forEach((e, i) => {
        for (let k = 0; k < rows; k++) {
          // left has 0 Hz at the bottom, right is mirrored
          const row = s === 0 ? rows - 1 - k : k;
          const at = 4 * (row * cols + first + i);
          let rgb;
          if (e.artifact) rgb = WHITE;
          else if (e.flat) rgb = k < 4 ? TICK : BLACK;
          else {
            const v = (toDb(e[side][k]) - dbLo) / (dbHi - dbLo);
            rgb = PALETTE[Math.max(0, Math.min(255, Math.round(255 * v)))];
          }
          img.data[at] = rgb[0];
          img.data[at + 1] = rgb[1];
          img.data[at + 2] = rgb[2];
          img.data[at + 3] = 255;
        }
      });
      const off = this.off[s];
      off.width = cols;
      off.height = rows;
      off.getContext('2d').putImageData(img, 0, 0);
      g.fillStyle = '#000';
      g.fillRect(PAD_L, top, plotW, sideH);
      g.imageSmoothingEnabled = false;
      g.drawImage(off, PAD_L, top, plotW, sideH);
      // a lane of ticks along the quiet top of the spectrogram, so you can see
      // when a pattern started rather than only that it is there now
      if (s === 0) this.#lane(g, { cols, epochs, first }, top, plotW);

      const y = (hz) => (s === 0 ? top + sideH * (1 - hz / hzMax) : top + (sideH * hz) / hzMax);
      g.strokeStyle = '#fff';
      g.lineWidth = 1.6;
      g.beginPath();
      let pen = false;
      epochs.forEach((e, i) => {
        const v = e[s === 0 ? 'sefl' : 'sefr'];
        if (!Number.isFinite(v) || e.artifact) {
          pen = false;
          return;
        }
        if (pen) g.lineTo(x(i), y(v));
        else g.moveTo(x(i), y(v));
        pen = true;
      });
      g.stroke();

      g.fillStyle = GREY;
      g.font = `12px ${FONT}`;
      g.textAlign = 'right';
      for (let hz = 0; hz <= hzMax; hz += 10) {
        const ty = y(hz);
        const nudge = ty < top + 6 ? 9 : ty > top + sideH - 6 ? -1 : 4;
        g.fillText(String(hz), PAD_L - 5, ty + nudge);
      }
      g.textAlign = 'left';
      g.fillStyle = '#d9dde0';
      g.font = `14px ${FONT}`;
      g.fillText(s === 0 ? 'L' : 'R', w - PAD_R + 8, top + sideH / 2 + 5);
    });

    // asymmetry strip, left-dominant up
    const mid = sideH + 20;
    const scale = 14 / 100;
    g.fillStyle = '#e8ecee';
    const barW = plotW / cols + 0.4;
    epochs.forEach((e, i) => {
      const v = e.asym * scale;
      g.fillRect(x(i) - barW / 2, v > 0 ? mid - v : mid, barW, Math.max(0.6, Math.abs(v)));
    });
    const asym = epochs.at(-1)?.asym ?? 0;
    const value = Math.round(Math.abs(asym));
    g.font = `12px ${FONT}`;
    g.fillStyle = GREY;
    g.fillText('ASYM', w - PAD_R + 4, mid - 4);
    g.fillStyle = '#fff';
    g.fillText(`${value ? (asym > 0 ? 'L' : 'R') : ''}${value}%`, w - PAD_R + 4, mid + 10);
    g.fillStyle = GREY;
    g.textAlign = 'right';
    g.fillText('100', PAD_L - 5, mid - 6);
    g.fillText('100', PAD_L - 5, mid + 16);

    const now = epochs.at(-1)?.t ?? 0;
    const span = this.settings.windowMin * 60;
    const step = span / 4;
    g.fillStyle = '#d9dde0';
    for (let k = 0; k <= 3; k++) {
      const t = now - k * step;
      if (t < 0) break;
      g.textAlign = k === 0 ? 'right' : 'center';
      g.fillText(clockText(t), PAD_L + plotW * (1 - k / 4), sideH + 51);
    }

    if (this.look) {
      const at = (t) => PAD_L + plotW * Math.max(0, Math.min(1, 1 - (now - t) / (cols * EPOCH_S)));
      const [from, to] = [at(this.look.from), at(this.look.to)];
      if (to > from) {
        // dark under white, so it shows on any color and on white columns
        for (const [stroke, width] of [['#000', 5], ['#fff', 2]]) {
          g.strokeStyle = stroke;
          g.lineWidth = width;
          for (const top of [0, sideH + 58]) g.strokeRect(from, top + 2.5, to - from, sideH - 5);
        }
      }
    }

    // color bar
    const barX = w - 9;
    for (let py = 0; py < h; py++) {
      const [r, gg, b] = PALETTE[Math.round(255 * (1 - py / h))];
      g.fillStyle = `rgb(${r},${gg},${b})`;
      g.fillRect(barX, py, 5, 1.5);
    }
    g.fillStyle = GREY;
    g.textAlign = 'right';
    g.fillText(String(dbHi), barX - 4, 11);
    g.fillText(`${dbLo} dB`.replace('-', '−'), barX - 4, h - 3);
  }
}
