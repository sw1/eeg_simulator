// the frozen close-up: eight seconds of the paused trace, magnified, beside a
// ready-made stretch at the same scale. spindles sit beside a propofol alpha,
// bursts beside slow waves that never go flat.
import { FS, CHANNELS } from '../generator.js';
import {
  VIEW_N, VIEW_S, snapshot, propofolExample, slowWaveExample,
} from '../closeup.js';
import { FEATURES } from '../features.js';
import { FLAT_UV } from '../metrics.js';
import { fit, FONT } from './canvas.js';
import { clockText } from './monitor.js';

const INK = '#16242b';
const SOFT = '#52646c';
const BAND_FILL = '#bfe3da';
const GUTTER = 46; // room for the scale bars, clear of the trace
const NEAR_UV = 20; // half-height of the lane magnified around zero
const KEYS = {
  spindle: `Top: the trace as the monitor has it. Bottom: the same eight seconds with only
    about 9 to 15 Hz kept, and its outline. Both sides share one scale.`,
  burst: `Top: the trace as the monitor has it. Bottom: the same eight seconds magnified
    around zero, so anything larger runs off the edge. Both sides share one scale.`,
};
const BAND_KEY = ` The band is ±${FLAT_UV} µV, which the simulator counts as flat.`;
const colorOf = (key) => FEATURES.find((f) => f.key === key).color;
const $ = (id) => document.getElementById(id);

export class Closeup {
  /** labels: the pattern-label settings, for quiz mode */
  constructor(sim, labels) {
    this.sim = sim;
    this.labels = labels;
    this.open = false;
    this.drawn = '';
    $('closeup-back').addEventListener('click', () => this.#step(-1));
    $('closeup-on').addEventListener('click', () => this.#step(1));
    $('closeup-names').addEventListener('click', () => labels.revealed.add('closeup'));
    this.kindButtons = [...$('closeup-kinds').children];
    for (const b of this.kindButtons) b.addEventListener('click', () => this.#choose(b.dataset.kind));
  }

  show(open) {
    this.open = open;
    this.shot = null;
    $('closeup').hidden = !open;
    $('closeup-open').setAttribute('aria-pressed', String(open));
  }

  /** which pattern is on show: 'burst' or 'spindle' */
  #choose(kind) {
    this.kind = kind;
    this.i = this.#steps().open;
  }

  /** the views Back and Forward walk through, and the one to open on */
  #steps() {
    return this.kind === 'burst' ? this.shot.bursts : this.shot;
  }

  #step(by) {
    this.i = Math.max(0, Math.min(this.#steps().views.length - 1, this.i + by));
  }

  /** the line under the heading, once names may be shown */
  #caption() {
    const { shot, i, sim } = this;
    const stretch = `Stretch ${i + 1} of ${this.#steps().views.length}`;
    if (this.kind === 'spindle') {
      const found = shot.spindles.length;
      return found ? `Spindle ${i + 1} of ${found} in the last minute`
        : `No spindles found in the last minute. ${stretch}`;
    }
    const { onsets } = shot.bursts;
    // a trace missing its waves looks flat, and samples alone cannot tell why
    const muted = sim.muted.size ? ' Waves are switched off by hand, so flat may not mean suppressed.' : '';
    if (!onsets.length) return `Flat, with no burst after it in the last minute. ${stretch}.${muted}`;
    const { from, to } = onsets[i];
    const long = `${from === 0 ? 'at least ' : ''}${((to - from) / FS).toFixed(1)} s`;
    return `Burst ${i + 1} of ${onsets.length} in the last minute, after ${long} flat.${muted}`;
  }

  draw(channel) {
    if (!this.open) return;
    const { sim } = this;
    // Skip 1 min and Jump work while paused, so the minute can change
    if (!this.shot || this.n !== sim.n || this.channel !== channel) {
      this.shot = snapshot(sim, channel);
      this.#choose(this.shot.bursts ? 'burst' : 'spindle');
      this.n = sim.n;
      this.channel = channel;
      this.drawn = '';
    }
    const burst = this.kind === 'burst';
    const example = burst ? (this.slowWaves ??= slowWaveExample())
      : (this.propofol ??= propofolExample());
    const hide = this.labels.quiz && !this.labels.revealed.has('closeup');
    const key = [this.kind, this.i, hide, this.sim.muted.size, $('closeup-case').clientWidth, window.devicePixelRatio].join('|');
    if (key === this.drawn) return;
    this.drawn = key;

    const { shot, i } = this;
    const { views } = this.#steps();
    const from = views[i];
    const start = shot.t0 + from / FS;
    $('closeup-case-name').textContent = `Your case, ${CHANNELS[channel]}, ${clockText(start)} to ${clockText(start + VIEW_S)}`;
    $('closeup-example-name').textContent = hide ? 'Comparison'
      : burst ? 'Large slow waves, no suppression' : 'Propofol alone, age 50';
    $('closeup-where').textContent = hide ? `Stretch ${i + 1} of ${views.length}` : this.#caption();
    $('closeup-back').disabled = i === 0;
    $('closeup-on').disabled = i === views.length - 1;
    $('closeup-names').hidden = !hide;
    // the switch names the patterns, so a quiz hides it with them
    $('closeup-kinds').hidden = hide || !(shot.bursts && shot.spindles.length);
    for (const b of this.kindButtons) b.setAttribute('aria-pressed', String(b.dataset.kind === this.kind));
    $('closeup-key').textContent = KEYS[this.kind] + (burst && !hide ? BAND_KEY : '');
    $('closeup-lesson').hidden = hide || burst;
    $('closeup-lesson-burst').hidden = hide || !burst;
    const lane = burst ? 'magnified around zero' : 'filtered to 9 to 15 Hz';
    $('closeup-case').setAttribute('aria-label', `Eight seconds of your case, raw and ${lane}`);
    $('closeup-example').setAttribute('aria-label', `Eight seconds of the comparison, raw and ${lane}`);

    // one scale for both sides, or the comparison means nothing
    const top = (k) => Math.max(
      ...[[shot, from], [example, example.from]].flatMap(([s, at]) =>
        [...s[k].subarray(at, at + VIEW_N)].map(Math.abs)),
      5,
    );
    if (burst) {
      const scale = { raw: top('x'), band: NEAR_UV };
      const color = hide ? SOFT : colorOf('burst');
      this.#pane($('closeup-case'), shot, from, scale, color, hide ? [] : shot.bursts.flats, !hide);
      this.#pane($('closeup-example'), example, example.from, scale, color, [], !hide);
      return;
    }
    const scale = { raw: top('x'), band: Math.max(top('wave'), top('outline')) };
    this.#pane($('closeup-case'), shot, from, scale,
      hide ? SOFT : colorOf(shot.spindles.length ? 'spindle' : 'alpha'), hide ? [] : shot.spindles);
    this.#pane($('closeup-example'), example, example.from, scale,
      hide ? SOFT : colorOf('alpha'), []);
  }

  /** marks: stretches to shade. band: shade the range that counts as flat */
  #pane(canvas, s, from, scale, color, marks, band = false) {
    const { g, w, h } = fit(canvas);
    const split = Math.round(h * 0.56);
    const foot = h - 18;
    const x = (i) => GUTTER + (i / (VIEW_N - 1)) * (w - GUTTER);
    g.fillStyle = color;
    g.globalAlpha = 0.12;
    for (const { from: a, to: b } of marks) {
      const left = Math.max(GUTTER, x(a - from));
      const right = Math.min(w, x(b - from));
      if (right > left) g.fillRect(left, 0, right - left, foot);
    }
    g.globalAlpha = 1;
    g.fillStyle = '#e3eae9';
    for (let k = 1; k < VIEW_S; k++) g.fillRect(x(k * FS), 0, 1, foot);
    g.fillRect(0, split, w, 1);

    const line = (v, mid, room, max, stroke, width, sign = 1) => {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.lineJoin = 'round';
      g.beginPath();
      for (let i = 0; i < VIEW_N; i++) g.lineTo(x(i), mid - (sign * v[from + i] * room) / max);
      g.stroke();
    };
    const rawRoom = split / 2 - 4;
    line(s.x, split / 2, rawRoom, scale.raw, INK, 1.5);
    const mid = (split + foot) / 2;
    const bandRoom = (foot - split) / 2 - 4;
    if (this.kind === 'burst') {
      const half = (FLAT_UV * bandRoom) / scale.band;
      g.fillStyle = band ? BAND_FILL : 'transparent';
      g.fillRect(GUTTER, mid - half, w - GUTTER, 2 * half);
      g.save();
      g.beginPath();
      g.rect(GUTTER, split + 1, w - GUTTER, foot - split - 1);
      g.clip();
      line(s.x, mid, bandRoom, scale.band, INK, 1.2);
      g.restore();
    } else {
      line(s.wave, mid, bandRoom, scale.band, color, 1.2);
      line(s.outline, mid, bandRoom, scale.band, INK, 1.8);
      line(s.outline, mid, bandRoom, scale.band, INK, 1.8, -1);
    }

    g.font = `12px ${FONT}`;
    g.textAlign = 'left';
    const bar = (uv, bottom, room, max) => {
      const px = (uv * room) / max;
      g.fillStyle = INK;
      g.fillRect(0, bottom - px, 2, px);
      g.fillText(`${uv} µV`, 6, bottom - 1);
    };
    bar(20, split - 5, rawRoom, scale.raw);
    bar(10, foot - 4, bandRoom, scale.band);
    g.fillStyle = SOFT;
    g.textAlign = 'center';
    for (let k = 1; k < VIEW_S; k++) g.fillText(`${k} s`, x(k * FS), h - 4);
  }
}
