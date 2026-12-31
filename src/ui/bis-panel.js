// A second, smaller monitor beside the SedLine-style one, showing a BIS-like
// number derived from the simulated index. Its target band is 40-60, the range
// usually quoted for BIS, against 25-50 for PSi, so the two panels disagree on
// screen even when they agree about the patient.
import { EPOCH_S } from '../metrics.js';
import { fit, FONT } from './canvas.js';

const GOLD = '#ffd21f';
const GREY = '#8d979c';
const PAD_L = 30;
const BIS_LO = 40;
const BIS_HI = 60;
const $ = (id) => document.getElementById(id);

export class BisPanel {
  /** monitor: the main monitor, so both trends cover the same minutes */
  constructor(sim, monitor) {
    this.sim = sim;
    this.monitor = monitor;
    this.on = false;
    this.drawn = '';
  }

  show(want) {
    this.on = want;
    $('bis-device').hidden = !want;
    $('bis-show').setAttribute('aria-pressed', String(want));
    $('bis-show').textContent = want ? 'Hide the BIS monitor' : 'Show a BIS monitor';
    this.drawn = '';
  }

  draw() {
    if (!this.on) return;
    const key = [this.sim.epochCount, this.monitor.settings.windowMin,
      $('bis-trend').clientWidth, window.devicePixelRatio].join('|');
    if (key === this.drawn) return;
    this.drawn = key;

    const e = this.sim.epochs.at(-1);
    $('bis-num').textContent = Number.isFinite(e?.bis) ? e.bis.toFixed(0) : '--';
    const gap = Number.isFinite(e?.bis) && Number.isFinite(e?.index)
      ? e.bis - e.index : NaN;
    $('bis-gap').textContent = Number.isFinite(gap)
      ? `${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(0)}` : '--';

    const cols = Math.round((this.monitor.settings.windowMin * 60) / EPOCH_S);
    const epochs = this.sim.epochs.slice(-cols);
    const first = cols - epochs.length;
    const { g, w, h } = fit($('bis-trend'));
    const x = (i) => PAD_L + ((first + i + 1) / cols) * (w - PAD_L - 6);
    const top = 8;
    const bottom = h - 10;
    const y = (v) => bottom - (v / 100) * (bottom - top);

    g.font = `12px ${FONT}`;
    g.textAlign = 'right';
    g.fillStyle = GREY;
    g.fillText('100', PAD_L - 5, top + 8);
    g.fillText('0', PAD_L - 5, bottom + 2);
    g.fillText('60', PAD_L - 5, y(BIS_HI) + 4);
    g.fillText('40', PAD_L - 5, y(BIS_LO) + 4);
    g.fillStyle = '#1b3320';
    g.fillRect(PAD_L, y(BIS_HI), w - PAD_L - 6, y(BIS_LO) - y(BIS_HI));

    // the simulated index underneath, faintly, so the two tracks can be read
    // against each other without flipping between panels
    const line = (keyName, color, width) => {
      const points = epochs
        .map((ep, i) => [x(i), ep[keyName]])
        .filter(([, v]) => Number.isFinite(v));
      if (!points.length) return null;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      for (const [px, v] of points) g.lineTo(px, y(v));
      g.stroke();
      return points.at(-1);
    };
    line('index', '#6f7f88', 1.2);
    const last = line('bis', GOLD, 1.6);
    if (last) {
      g.fillStyle = GOLD;
      g.beginPath();
      g.arc(last[0], y(last[1]), 3.5, 0, 2 * Math.PI);
      g.fill();
    }
  }
}
