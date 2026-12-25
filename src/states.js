// preset states. amplitudes are hand-set teaching values for a middle-aged
// adult on propofol or a volatile, chosen to reproduce the patterns described
// in eeg.docx. they are modeling assumptions, not fits to patient data.
import { resolveParams, mixParams } from './params.js';

const bands = (slow, delta, theta, alpha, beta, gamma) => ({
  slow, delta, theta, alpha, beta, gamma,
});

const AWAKE = resolveParams({
  bands: bands(
    { amp: 3 }, { amp: 3 }, { amp: 2.5 }, { amp: 3 },
    { amp: 4.5, freq: 20 }, { amp: 3 },
  ),
  emg: 0.45,
  blink: 0.5,
});

// disinhibition: beta rises before slow and alpha take over
const EXCITED = resolveParams({
  bands: bands(
    { amp: 6 }, { amp: 6 }, { amp: 4 }, { amp: 4, freq: 11.5 },
    { amp: 8, freq: 17, bw: 3 }, { amp: 2 },
  ),
  emg: 0.2,
});

const SURGICAL = resolveParams({
  bands: bands(
    { amp: 14 }, { amp: 9 }, { amp: 2.5, bw: 1.3 }, { amp: 8, freq: 10 },
    { amp: 2.2, freq: 17, bw: 2.5 }, { amp: 0.5 },
  ),
});

const POST_INDUCTION = resolveParams({
  bands: bands(
    { amp: 22 }, { amp: 14 }, { amp: 5, bw: 1.3 }, { amp: 6, freq: 9.5 },
    { amp: 1.8, freq: 16, bw: 2.5 }, { amp: 0.4 },
  ),
});

const BURST = resolveParams({
  bands: bands(
    { amp: 16 }, { amp: 13 }, { amp: 7, bw: 1.3 }, { amp: 7, freq: 9 },
    { amp: 1.8, freq: 16, bw: 2.5 }, { amp: 0.4 },
  ),
  suppression: 0.6,
});

// alpha drifts up and fades while slow power falls away
const LIGHTENING = resolveParams({
  bands: bands(
    { amp: 6 }, { amp: 5 }, { amp: 3 }, { amp: 5, freq: 12.5, bw: 1.2 },
    { amp: 4.5, freq: 19 }, { amp: 1.2 },
  ),
});

// each step is [seconds after the state is chosen, params]
export const STATES = [
  {
    key: 'awake',
    label: 'Awake',
    steps: [[8, AWAKE]],
    note: 'Low amplitude and fast. Look for beta and gamma, muscle activity and blinks, which mark the spectrogram with white lines.',
  },
  {
    key: 'induction',
    label: 'Induction',
    steps: [[25, EXCITED], [60, POST_INDUCTION], [180, SURGICAL]],
    note: 'Beta rises briefly, then large slow waves arrive and an alpha band forms. About 3 minutes to surgical depth.',
  },
  {
    key: 'surgical',
    label: 'Surgical depth',
    steps: [[20, SURGICAL]],
    note: 'Alpha near 10 Hz riding on slow delta. The spectrogram shows two warm bands with a cooler gap between them.',
  },
  {
    key: 'burst',
    label: 'Burst suppression',
    steps: [[40, BURST]],
    note: 'Bursts separated by flat stretches: deeper than needed unless that is the goal. The suppression ratio climbs over the next minute.',
  },
  {
    key: 'emergence',
    label: 'Emergence',
    done: 'Emergence finished, now awake',
    steps: [[90, LIGHTENING], [200, mixParams(LIGHTENING, AWAKE, 0.6)], [240, AWAKE]],
    note: 'Slow power falls, alpha drifts faster and fades into beta, then muscle activity returns. About 4 minutes, ending at the same settings as Awake.',
  },
];

const smooth = (w) => w * w * (3 - 2 * w);

/** a source that moves from wherever it is to the chosen state */
export class StateSource {
  constructor(key = 'awake') {
    this.state = STATES.find((s) => s.key === key);
    this.start = 0;
    this.path = [[0, this.state.steps.at(-1)[1]]];
  }

  select(key, t) {
    const next = STATES.find((s) => s.key === key);
    if (!next) throw new Error(`unknown state: ${key}`);
    const now = this.at(t);
    this.state = next;
    this.start = t;
    this.path = [[0, now], ...next.steps];
  }

  /** params once the chosen state is fully reached */
  settled() {
    return this.path.at(-1)[1];
  }

  /** seconds until the chosen state is fully reached, and the full length */
  remaining(t) {
    const total = this.path.at(-1)[0];
    return { left: Math.max(0, total - (t - this.start)), total };
  }

  at(t) {
    const s = Math.max(0, t - this.start);
    const i = this.path.findIndex(([time]) => time > s);
    if (i === -1) return this.path.at(-1)[1];
    const [t0, a] = this.path[i - 1];
    const [t1, b] = this.path[i];
    return mixParams(a, b, smooth((s - t0) / (t1 - t0)));
  }
}
