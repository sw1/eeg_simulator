// the frozen close-up: eight seconds of the paused trace, magnified, beside a
// ready-made stretch at the same scale. spindles sit beside a propofol alpha,
// bursts beside slow waves that never go flat, artifacts beside a clean stretch
// of the same case, and alpha on slow waves gets both of its patterns and their
// spectra.
import { FS, CHANNELS } from '../generator.js';
import {
  VIEW_N, VIEW_S, cleanExample, snapshot, propofolExample, rideExamples, slowWaveExample,
} from '../closeup.js';
import { FEATURES } from '../features.js';
import { ARTIFACT_UV, EPOCH_S, FLAT_UV } from '../metrics.js';
import { toDb } from '../spectrum.js';
import { fit, FONT } from './canvas.js';
import { clockText } from './monitor.js';

const INK = '#16242b';
const SOFT = '#52646c';
const BAND_FILL = '#bfe3da';
const CELL = '#dfe9e7';
const HELD = '#6b7a81';
const GUTTER = 46; // room for the scale bars, clear of the trace
const NEAR_UV = 20; // half-height of the lane magnified around zero
const KEYS = {
  spindle: `Top: the trace as the monitor has it. Bottom: the same eight seconds with only
    about 9 to 15 Hz kept, and its outline. Both sides share one scale.`,
  burst: `Top: the trace as the monitor has it. Bottom: the same eight seconds magnified
    around zero, so anything larger runs off the edge. Both sides share one scale.`,
  ride: `Top: the trace as the monitor has it. Bottom: only about 8 to 13 Hz kept, over the
    slow wave as a dark line, drawn to fit rather than to the scale bar. Shaded where the slow
    wave is above zero. All three traces share one scale.`,
  artifact: `Top: the trace as the monitor has it. Bottom: the index and this side's spectral
    edge in Hz, as the monitor showed them every ${EPOCH_S} seconds. Both sides share one scale.`,
};
const CUTOFF_KEY = ` White cells are rejected, as in the spectrogram. Gray numbers are held from
  before. The dashed lines are the ±${ARTIFACT_UV} µV cutoff.`;
const PATTERNS = {
  crest: 'Alpha is largest on the crests of the slow wave (peak-max)',
  trough: 'Alpha is largest in the troughs of the slow wave (trough-max)',
};
const HZ = 30; // top of the spectra
const DB = [-20, 30];
const BAND_KEY = ` The band is ±${FLAT_UV} µV, which the simulator counts as flat.`;
const colorOf = (key) => FEATURES.find((f) => f.key === key).color;
const $ = (id) => document.getElementById(id);

/** the stretches of a view where the slow wave is above zero */
function crests(slow, from) {
  const out = [];
  for (let i = from; i < from + VIEW_N; i++) {
    if (slow[i] <= 0) continue;
    if (out.length && out.at(-1).to === i) out.at(-1).to = i + 1;
    else out.push({ from: i, to: i + 1 });
  }
  return out;
}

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

  /** which pattern is on show: 'burst', 'spindle', 'ride' or 'artifact' */
  #choose(kind) {
    this.kind = kind;
    this.i = this.#steps().open;
  }

  /** the views Back and Forward walk through, and the one to open on */
  #steps() {
    const { bursts, ride, artifacts } = this.shot;
    return { burst: bursts, ride, artifact: artifacts }[this.kind] ?? this.shot;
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
    if (this.kind === 'ride') {
      const off = sim.muted.has('slow') || sim.muted.has('alpha')
        ? ' A wave it needs is switched off by hand.' : '';
      const found = PATTERNS[shot.ride.pattern]
        ?? 'No clear pattern: the size of the alpha does not follow the slow wave';
      return `${found}, over the last minute. ${stretch}.${off}`;
    }
    if (this.kind === 'artifact') {
      const { found } = shot.artifacts;
      const { peak, ch } = found[i];
      return `Artifact ${i + 1} of ${found.length} in the last minute, reaching ${Math.round(peak)} µV on ${CHANNELS[ch]}`;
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
      const { bursts, ride, spindles, artifacts } = this.shot;
      this.#choose(bursts ? 'burst' : ride.pattern ? 'ride'
        : artifacts && !spindles.length ? 'artifact' : 'spindle');
      this.n = sim.n;
      this.channel = channel;
      this.drawn = '';
    }
    const burst = this.kind === 'burst';
    const ride = this.kind === 'ride';
    const artifact = this.kind === 'artifact';
    const clean = artifact ? this.shot.artifacts.clean[this.i] : null;
    if (ride) this.pair ??= rideExamples();
    const example = ride ? this.pair.crest : burst ? (this.slowWaves ??= slowWaveExample())
      : !artifact ? (this.propofol ??= propofolExample())
        : clean === null ? (this.clean ??= cleanExample()) : { ...this.shot, from: clean };
    const hide = this.labels.quiz && !this.labels.revealed.has('closeup');
    const key = [this.kind, this.i, hide, this.sim.muted.size, $('closeup-case').clientWidth, window.devicePixelRatio].join('|');
    if (key === this.drawn) return;
    this.drawn = key;

    const { shot, i } = this;
    const { views } = this.#steps();
    const from = views[i];
    const start = shot.t0 + from / FS;
    const when = (t) => `${CHANNELS[channel]}, ${clockText(t)} to ${clockText(t + VIEW_S)}`;
    $('closeup-case-name').textContent = `Your case, ${when(start)}`;
    $('closeup-example-name').textContent = hide ? 'Comparison'
      : ride ? 'Example: largest on the crests (peak-max)'
        : burst ? 'Large slow waves, no suppression'
          : !artifact ? 'Propofol alone, age 50'
            : clean === null ? 'Example: awake, no blinks' : `Clean, same case, ${when(shot.t0 + clean / FS)}`;
    $('closeup-where').textContent = hide ? `Stretch ${i + 1} of ${views.length}` : this.#caption();
    $('closeup-back').disabled = i === 0;
    $('closeup-on').disabled = i === views.length - 1;
    $('closeup-names').hidden = !hide;
    // the switch names the patterns, so a quiz hides it with them
    $('closeup-kinds').hidden = hide;
    for (const b of this.kindButtons) {
      b.setAttribute('aria-pressed', String(b.dataset.kind === this.kind));
      b.disabled = (b.dataset.kind === 'burst' && !shot.bursts)
        || (b.dataset.kind === 'artifact' && !shot.artifacts);
    }
    $('closeup-key').textContent = KEYS[this.kind] + (hide ? '' : burst ? BAND_KEY : artifact ? CUTOFF_KEY : '');
    $('closeup-lesson').hidden = hide || this.kind !== 'spindle';
    $('closeup-lesson-burst').hidden = hide || !burst;
    for (const id of ['closeup-lesson-ride', 'closeup-lesson-depth']) $(id).hidden = hide || !ride;
    $('closeup-lesson-artifact').hidden = hide || !artifact;
    for (const id of ['closeup-trough-pane', 'closeup-spectra-pane']) $(id).hidden = !ride;
    $('closeup-panes').classList.toggle('ride', ride);
    const lane = ride ? 'the alpha over the slow wave'
      : burst ? 'magnified around zero'
        : artifact ? 'with the index and spectral edge under it' : 'filtered to 9 to 15 Hz';
    $('closeup-case').setAttribute('aria-label', `Eight seconds of your case, raw and ${lane}`);
    $('closeup-example').setAttribute('aria-label', `Eight seconds of the comparison, raw and ${lane}`);

    // one scale for every trace, or the comparison means nothing
    const traces = [[shot, from], [example, example.from]];
    if (ride) {
      traces[0][0] = { x: shot.x, ...shot.ride };
      traces.push([this.pair.trough, this.pair.trough.from]);
    }
    const top = (k) => Math.max(
      ...traces.flatMap(([s, at]) =>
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
    if (artifact) {
      const scale = { raw: top('x') };
      const edge = channel % 2 ? 'sefr' : 'sefl';
      this.#pane($('closeup-case'), shot, from, scale, SOFT, hide ? [] : shot.artifacts.found, !hide, edge);
      this.#pane($('closeup-example'), example, example.from, scale, SOFT, [], !hide, edge);
      return;
    }
    if (ride) {
      $('closeup-trough-name').textContent = hide ? 'Comparison 2' : 'Example: largest in the troughs (trough-max)';
      if (hide) $('closeup-example-name').textContent = 'Comparison 1';
      const scale = { raw: top('x'), band: top('alpha'), slow: top('slow') };
      ['closeup-case', 'closeup-example', 'closeup-trough'].forEach((id, k) => {
        const [s, at] = traces[k];
        this.#pane($(id), s, at, scale, hide ? SOFT : colorOf('alpha'), crests(s.slow, at));
      });
      this.#spectra($('closeup-spectra'), hide);
      return;
    }
    const scale = { raw: top('x'), band: Math.max(top('wave'), top('outline')) };
    this.#pane($('closeup-case'), shot, from, scale,
      hide ? SOFT : colorOf(shot.spindles.length ? 'spindle' : 'alpha'), hide ? [] : shot.spindles);
    this.#pane($('closeup-example'), example, example.from, scale,
      hide ? SOFT : colorOf('alpha'), []);
  }

  /**
   * marks: stretches to shade. cutoff: show the range that counts as flat, or
   * what counts as artifact. edge: which side's spectral edge to list
   */
  #pane(canvas, s, from, scale, color, marks, cutoff = false, edge = null) {
    const { g, w, h } = fit(canvas);
    const split = Math.round(h * 0.56);
    const foot = h - 18;
    const x = (i) => GUTTER + (i / (VIEW_N - 1)) * (w - GUTTER);
    g.fillStyle = color;
    g.globalAlpha = 0.12;
    for (const { from: a, to: b } of marks) {
      const left = Math.max(GUTTER, x(a - from));
      const right = Math.min(w, x(b - from));
      if (right > left) g.fillRect(left, 0, right - left, edge ? split : foot);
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
      g.fillStyle = cutoff ? BAND_FILL : 'transparent';
      g.fillRect(GUTTER, mid - half, w - GUTTER, 2 * half);
      g.save();
      g.beginPath();
      g.rect(GUTTER, split + 1, w - GUTTER, foot - split - 1);
      g.clip();
      line(s.x, mid, bandRoom, scale.band, INK, 1.2);
      g.restore();
    } else if (edge) {
      const y = (ARTIFACT_UV * rawRoom) / scale.raw;
      if (cutoff && y <= rawRoom) {
        g.strokeStyle = SOFT;
        g.lineWidth = 1;
        g.setLineDash([5, 4]);
        g.beginPath();
        for (const at of [split / 2 - y, split / 2 + y]) {
          g.moveTo(GUTTER, at);
          g.lineTo(w, at);
        }
        g.stroke();
        g.setLineDash([]);
      }
      this.#readings(g, s, from, edge, { x, w, top: split + 1, foot, cutoff });
    } else if (this.kind === 'ride') {
      line(s.alpha, mid, bandRoom, scale.band, color, 1.2);
      line(s.slow, mid, bandRoom, scale.slow, INK, 1.8);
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
    bar(edge ? 100 : 20, split - 5, rawRoom, scale.raw);
    if (!edge) bar(10, foot - 4, bandRoom, scale.band);
    g.fillStyle = SOFT;
    g.textAlign = 'center';
    for (let k = 1; k < VIEW_S; k++) g.fillText(`${k} s`, x(k * FS), h - 4);
  }

  /** the index and spectral edge of each epoch in view, under its own 1.2 s */
  #readings(g, s, from, edge, { x, w, top, foot, cutoff }) {
    const rows = [top + (foot - top) * 0.36, top + (foot - top) * 0.76];
    g.font = `12px ${FONT}`;
    g.fillStyle = SOFT;
    g.textAlign = 'left';
    ['Index', 'Edge'].forEach((name, k) => g.fillText(name, 0, rows[k] + 4));
    for (const e of s.epochs) {
      const end = Math.round((e.t - s.t0) * FS) - from;
      const a = x(end - EPOCH_S * FS);
      const b = x(end);
      if (b <= GUTTER || a >= w) continue;
      const left = Math.max(GUTTER, a);
      const right = Math.min(w, b);
      g.fillStyle = cutoff && e.artifact ? '#fff' : CELL;
      g.fillRect(left + 1, top + 5, right - left - 2, foot - top - 9);
      if (cutoff && e.artifact) {
        g.strokeStyle = SOFT;
        g.lineWidth = 1;
        g.strokeRect(left + 1.5, top + 5.5, right - left - 3, foot - top - 10);
      }
      if (a < GUTTER - 1 || b > w + 1) continue; // cut by the view: no room to read it
      g.textAlign = 'center';
      const put = (v, digits, y, ink) => {
        g.fillStyle = ink;
        g.fillText(Number.isFinite(v) ? v.toFixed(digits) : '--', (a + b) / 2, y + 4);
      };
      put(e.index, 0, rows[0], cutoff && (e.dirty || e.flat) ? HELD : INK);
      put(e[edge], 1, rows[1], INK);
    }
  }

  /** both examples' spectra on one set of axes: the thick curve is the crest one */
  #spectra(canvas, hide) {
    const { g, w, h } = fit(canvas);
    const foot = h - 34;
    const x = (hz) => GUTTER + (hz / HZ) * (w - GUTTER - 8);
    const y = (db) => 8 + ((DB[1] - Math.max(DB[0], Math.min(DB[1], db))) / (DB[1] - DB[0])) * (foot - 8);
    g.font = `12px ${FONT}`;
    g.textAlign = 'right';
    for (let db = DB[0]; db <= DB[1]; db += 10) {
      g.fillStyle = '#e3eae9';
      g.fillRect(GUTTER, y(db), w - GUTTER - 8, 1);
      g.fillStyle = SOFT;
      g.fillText(String(db).replace('-', '−'), GUTTER - 6, y(db) + 4);
    }
    g.textAlign = 'center';
    for (let hz = 0; hz < HZ; hz += 5) g.fillText(hz, x(hz), foot + 16);
    g.fillText('Hz', x(HZ) - 6, foot + 16);
    const curves = [
      [this.pair.crest, colorOf('alpha'), 5, hide ? 'Comparison 1' : 'Crests'],
      [this.pair.trough, INK, 1.4, hide ? 'Comparison 2' : 'Troughs'],
    ];
    curves.forEach(([{ spec }, stroke, width, name], i) => {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.lineJoin = 'round';
      g.globalAlpha = i ? 1 : 0.45;
      g.beginPath();
      for (let k = Math.ceil(0.5 / spec.df); k * spec.df <= HZ; k++) g.lineTo(x(k * spec.df), y(toDb(spec.power[k])));
      g.stroke();
      const key = 20 + 18 * i;
      g.beginPath();
      g.moveTo(w - 128, key);
      g.lineTo(w - 104, key);
      g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = INK;
      g.textAlign = 'left';
      g.fillText(name, w - 98, key + 4);
    });
    g.fillText('Power, dB re 1 µV²/Hz', GUTTER, h - 2);
  }
}
