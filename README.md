# EEG simulator

A browser-based teaching simulator of an intraoperative EEG monitor, for
anesthesia residents. The screen follows the layout of the Masimo SedLine.

**For teaching only, not for clinical use.** The index is a simulation, not
Masimo's PSi algorithm, which is proprietary. This project is not affiliated
with Masimo.

![Surgical depth](docs/surgical-depth.png)

## Run it

Needs [Node](https://nodejs.org) 20 or later. Nothing to install.

```bash
npm start   # then open http://localhost:8000
npm test
```

Opening `index.html` directly does not work, because browsers do not load
JavaScript modules from `file://`. Any static host, such as GitHub Pages, does.

## What it does

- Four frontal channels (L1, R1, L2, R2), left and right spectrograms, asymmetry,
  spectral edge, EMG, suppression ratio and artifact.
- Drugs, age and events, with an editable bolus and an editable infusion rate per
  intravenous drug. Changing the rate of a running infusion redials the pump.
- States: awake, induction, surgical depth, burst suppression and emergence.
  Each is reached gradually, or at once with "Jump to it". Choosing a state resets
  the wave sliders and switches all waves on.
- The trace split into slow, delta, theta, alpha, beta and gamma waves, with
  amplitude and frequency sliders. The rows add up to the trace exactly.
- A suppression slider beside them. Suppression is a gate on the whole signal,
  not a wave, so no amount of slow delta produces it: it is what makes the black
  columns and the suppression ratio.
- An Instructions tab covering every control, and a Teaching guide tab: what the
  simulator is for, how the signal is made and measured, the bands, the states,
  burst suppression, the drug signatures, age and MAC, when the index misleads,
  worked cases with hidden answers, and the model's known mismatches with the
  literature, with references. Its "Show me" buttons load a matching case into
  the Simulator tab. The simulation waits while either tab is open.
- A live power spectrum, with a curve you can keep for comparison.
- A switch that makes alpha largest on the crests or in the troughs of the slow
  wave, off by default. The trace changes and the spectrum does not. The frozen
  close-up shows both patterns side by side.
- The same close-up puts a blink beside a clean stretch of the same case, with the
  index and spectral edge shown at the time. A blink holds the index and blanks
  the spectral edge until it has left the 4 s analysis window.
- Its Waves view takes the frozen stretch apart: switch each wave off or change its
  amount, and see the trace and spectrum that are left over the originals. The split
  is exact because the simulator keeps each wave it adds, which no monitor can do.
- Markers for the patterns worth teaching: spindles, a steady alpha, a theta
  hump, fast activity and bursts. They are detected from the drawn signal by
  `src/features.js`, never read from the patient state, so they can be wrong
  where a monitor would be. Off by default, one switch per pattern, and a quiz
  setting that hides the name until you click the marker.

Every number and both spectrograms are measured from the generated samples.
Nothing is drawn from the settings, so the index can be fooled as a real one is.

One exception: while waves are switched off by hand, the suppression ratio uses the
simulator's own burst state, because a trace missing its waves looks flat.

## How it fits together

| File | Role |
| --- | --- |
| `src/params.js` | the parameter interface, with units, limits and defaults |
| `src/features.js` | pattern detectors for the teaching labels |
| `src/closeup.js` | which stretch the frozen close-up shows, and its comparison examples |
| `src/states.js` | preset states as a parameter source |
| `src/generator.js` | parameters in, samples out; no DOM, seeded |
| `src/spectrum.js` | multitaper spectrum, band power, spectral edge |
| `src/metrics.js` | index, suppression ratio, EMG and artifact from samples |
| `src/simulation.js` | clock, history and slider overrides |
| `src/examples.js` | named examples that a `data-example` button loads |
| `src/ui/guide-content.js` | the Teaching guide text, as data, so tests can check it |
| `src/ui/`, `src/main.js` | the screen |

To add drugs, age or events, write a source: any object with `at(t)`, where `t`
is simulated seconds, that returns the fields it models.

```js
const source = {
  at: (t) => ({
    bands: { alpha: { amp: 8, freq: 10 }, delta: { amp: 9 } },
    suppression: 0,
  }),
};
sim.setSource(source);
```

## Limits

- Band amplitudes, state timings and the index constants are hand-set to
  reproduce textbook patterns. They are not fitted to patient recordings.
- Decibels are relative to 1 µV²/Hz, so the default color range (-15 to 20 dB)
  differs from the real monitor's.
- Trends and spectrogram share one time window here. The real monitor always
  shows 20 minutes of spectrogram.
- The spectral edge covers 0.5 to 30 Hz.
