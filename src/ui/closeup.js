// the frozen close-up: eight seconds of the paused trace, magnified, beside a
// ready-made propofol stretch at the same scale.
import { FS, CHANNELS } from '../generator.js';
import { VIEW_N, VIEW_S, snapshot, propofolExample } from '../closeup.js';
import { FEATURES } from '../features.js';
import { fit, FONT } from './canvas.js';
import { clockText } from './monitor.js';

const INK = '#16242b';
const SOFT = '#52646c';
const GUTTER = 46; // room for the scale bars, clear of the trace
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
  }

  show(open) {
    this.open = open;
    this.shot = null;
    $('closeup').hidden = !open;
    $('closeup-open').setAttribute('aria-pressed', String(open));
  }

  #step(by) {
    this.i = Math.max(0, Math.min(this.shot.views.length - 1, this.i + by));
  }

  draw(channel) {
    if (!this.open) return;
    const { sim } = this;
    // Skip 1 min and Jump work while paused, so the minute can change
    if (!this.shot || this.n !== sim.n || this.channel !== channel) {
      this.shot = snapshot(sim, channel);
      this.i = this.shot.open;
      this.n = sim.n;
      this.channel = channel;
      this.drawn = '';
    }
    this.example ??= propofolExample();
    const hide = this.labels.quiz && !this.labels.revealed.has('closeup');
    const key = [this.i, hide, $('closeup-case').clientWidth, window.devicePixelRatio].join('|');
    if (key === this.drawn) return;
    this.drawn = key;

    const { shot, example, i } = this;
    const from = shot.views[i];
    const found = shot.spindles.length;
    const start = shot.t0 + from / FS;
    $('closeup-case-name').textContent = `Your case, ${CHANNELS[channel]}, ${clockText(start)} to ${clockText(start + VIEW_S)}`;
    $('closeup-example-name').textContent = hide ? 'Comparison' : 'Propofol alone, age 50';
    let where = `Stretch ${i + 1} of ${shot.views.length}`;
    if (!hide) {
      where = found ? `Spindle ${i + 1} of ${found} in the last minute`
        : `No spindles found in the last minute. ${where}`;
    }
    $('closeup-where').textContent = where;
    $('closeup-back').disabled = i === 0;
    $('closeup-on').disabled = i === shot.views.length - 1;
    $('closeup-names').hidden = !hide;
    $('closeup-lesson').hidden = hide;

    // one scale for both sides, or the comparison means nothing
    const top = (k) => Math.max(
      ...[[shot, from], [example, example.from]].flatMap(([s, at]) =>
        [...s[k].subarray(at, at + VIEW_N)].map(Math.abs)),
      5,
    );
    const scale = { raw: top('x'), band: Math.max(top('wave'), top('outline')) };
    this.#pane($('closeup-case'), shot, from, scale,
      hide ? SOFT : colorOf(found ? 'spindle' : 'alpha'), hide ? [] : shot.spindles);
    this.#pane($('closeup-example'), example, example.from, scale,
      hide ? SOFT : colorOf('alpha'), []);
  }

  #pane(canvas, s, from, scale, color, spindles) {
    const { g, w, h } = fit(canvas);
    const split = Math.round(h * 0.56);
    const foot = h - 18;
    const x = (i) => GUTTER + (i / (VIEW_N - 1)) * (w - GUTTER);
    g.fillStyle = color;
    g.globalAlpha = 0.12;
    for (const { from: a, to: b } of spindles) {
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
    line(s.wave, mid, bandRoom, scale.band, color, 1.2);
    line(s.outline, mid, bandRoom, scale.band, INK, 1.8);
    line(s.outline, mid, bandRoom, scale.band, INK, 1.8, -1);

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
