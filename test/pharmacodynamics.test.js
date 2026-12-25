/**
 * Tests for the drug / age / event model. Run with: node --test
 *
 * Each drug gets a test for the signature a resident is supposed to learn from
 * it, written against the qualitative claim in the source paper rather than
 * against the model's own arithmetic, so that retuning a parameter inside its
 * sourced range does not silently break the teaching point.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createPharmacodynamics } from '../src/pharmacodynamics.js';
import {
  DRUGS,
  SENSITIVITY,
  SUPPRESSION,
  PATIENT
} from '../src/drug-parameters.js';

const AWAKE_AGE = 40;
const YOUNG = 28;
const OLD = 90;

/** A steady state at a reference exposure, long after everything has settled. */
const steady = (doses, ageYears = AWAKE_AGE, t = 2400) =>
  createPharmacodynamics({ patient: { ageYears }, doses }).at(t);

const awake = (ageYears = AWAKE_AGE) =>
  createPharmacodynamics({ patient: { ageYears } }).at(0);

/**
 * The rate that reaches reference depth at a given age. refRate is anchored to
 * the 50-year-old reference, and PATIENT.hypnoticPotencyLog10PerYear makes the
 * same rate worth more exposure with age, so a young adult needs a third more
 * of it: 133 µg/kg/min here, which is an ordinary maintenance rate.
 */
const refPropofolRate = (ageYears) =>
  DRUGS.propofol.kinetics.refRate /
  Math.pow(10, PATIENT.hypnoticPotencyLog10PerYear.value * (ageYears - PATIENT.ageRefYears));

const propofolGa = (ageYears = YOUNG) =>
  steady(
    [{ drug: 'propofol', kind: 'infusion', t: 0, rate: refPropofolRate(ageYears) }],
    ageYears
  );

const sevoGa = (ageYears = YOUNG, mac = 1.0) =>
  steady([{ drug: 'sevoflurane', kind: 'inhaled', t: 0, mac }], ageYears);

test('awake baseline: artefacts present, nothing suppressed', () => {
  const p = awake();
  assert.equal(p.suppression, 0);
  assert.equal(p.spindle, 0);
  assert.ok(p.emg > 0.4, 'awake EMG should be high');
  assert.ok(p.blink > 0.4, 'awake blink should be high');
  assert.ok(p.bands.alpha.amp > 0);
  assert.ok(p.detail.sedation < 0.01);
});

test('propofol: frontal alpha near 10 Hz on slow waves', () => {
  const p = propofolGa();
  const base = awake(YOUNG);
  assert.ok(
    p.bands.alpha.amp > base.bands.alpha.amp,
    'alpha should grow, not shrink'
  );
  assert.ok(
    p.bands.slow.amp > 2 * base.bands.slow.amp,
    'slow waves should dominate'
  );
  // Akeju 2014: propofol alpha peak 10.3 ± 1.1 Hz.
  assert.ok(p.bands.alpha.freq > 9.2 && p.bands.alpha.freq < 11.4);
  assert.ok(p.bands.beta.amp < base.bands.beta.amp, 'beta should fall');
  assert.ok(p.emg < 0.2 && p.blink < 0.05, 'artefacts should go');
  assert.equal(p.suppression, 0, 'a reference exposure is not deep enough');
});

test('sevoflurane: like propofol but with theta and a lower alpha peak', () => {
  const sevo = sevoGa();
  const prop = propofolGa();
  // Akeju 2014, n = 30 each: sevoflurane carries more theta and beta power at
  // similar slow and alpha power, with a lower alpha peak (9.2 vs 10.3 Hz).
  assert.ok(sevo.bands.theta.amp > prop.bands.theta.amp, 'more theta');
  assert.ok(sevo.bands.beta.amp > prop.bands.beta.amp, 'more beta');
  assert.ok(sevo.bands.alpha.freq < prop.bands.alpha.freq, 'lower alpha peak');
  assert.ok(sevo.bands.alpha.amp > awake(YOUNG).bands.alpha.amp);
  assert.ok(sevo.bands.slow.amp > 2 * awake(YOUNG).bands.slow.amp);
});

test('the other volatiles behave like sevoflurane', () => {
  for (const drug of ['isoflurane', 'desflurane']) {
    const p = steady([{ drug, kind: 'inhaled', t: 0, mac: 1.0 }], YOUNG);
    assert.ok(p.bands.alpha.amp > awake(YOUNG).bands.alpha.amp, drug);
    assert.ok(p.bands.theta.amp > propofolGa().bands.theta.amp, drug);
    assert.ok(p.bands.alpha.freq < 10, drug);
  }
});

test('ketamine: beta/gamma up, no frontal alpha, never suppresses', () => {
  const ket = steady(
    [{ drug: 'ketamine', kind: 'bolus', t: 0, dose: 1.5 }],
    AWAKE_AGE,
    120
  );
  const base = awake();
  const prop = propofolGa(AWAKE_AGE);
  // Akeju 2016: gamma rises and the 9-27 Hz range falls against awake; against
  // a GABAergic agent the gamma difference is the striking one.
  assert.ok(ket.bands.gamma.amp > prop.bands.gamma.amp, 'gamma above propofol');
  assert.ok(ket.bands.beta.amp > prop.bands.beta.amp, 'beta above propofol');
  assert.ok(ket.bands.theta.amp > base.bands.theta.amp, 'theta up vs awake');
  assert.ok(ket.bands.beta.amp < base.bands.beta.amp, 'beta down vs awake');
  assert.ok(ket.bands.alpha.amp < base.bands.alpha.amp, 'no alpha peak');
  assert.ok(ket.detail.sedation > 0.5, 'but the patient is anesthetised');

  // No dose of ketamine produces burst suppression.
  const huge = steady(
    [{ drug: 'ketamine', kind: 'bolus', t: 0, dose: 10 }],
    OLD,
    120
  );
  assert.equal(huge.suppression, 0);
});

test('dexmedetomidine: spindles near the top of the alpha band, slow waves', () => {
  // Akeju 2014 gave 1 µg/kg over 10 min then 0.7 µg/kg/h, so the test does too.
  const dex = steady(
    [
      { drug: 'dexmedetomidine', kind: 'bolus', t: 0, dose: 1 },
      { drug: 'dexmedetomidine', kind: 'infusion', t: 600, rate: 0.7 }
    ],
    YOUNG,
    1800
  );
  const base = awake(YOUNG);
  assert.ok(dex.spindle > 0.5, 'the waxing and waning is the whole point');
  assert.ok(dex.bands.alpha.freq >= 12, 'spindles sit above propofol alpha');
  assert.ok(dex.bands.slow.amp > base.bands.slow.amp, 'slow waves appear');
  // Akeju 2014: slow power under dexmedetomidine (-0.4 dB) was far below
  // propofol GA (13.2 dB). Indices read low, but it is not propofol-deep.
  assert.ok(
    dex.bands.slow.amp < propofolGa().bands.slow.amp,
    'but less slow power than propofol general anesthesia'
  );
  assert.equal(dex.suppression, 0, 'dexmedetomidine does not suppress');
});

test('an ordinary opioid dose blunts a stimulus without reading as depth', () => {
  // Olofsen 2002, n = 36: remifentanil at 8 ng/ml did not change the
  // sevoflurane C50 derived from BIS. An ordinary dose is antinociception, not
  // hypnosis. Until the opioid tables were separated, every opioid used
  // fentanyl's 30 µg/kg signature, so 1 µg/kg of remifentanil on its own put
  // the index in the sixties.
  const base = awake();
  for (const [drug, dose] of [['remifentanil', 1], ['fentanyl', 2]]) {
    const op = steady([{ drug, kind: 'bolus', t: 0, dose }], AWAKE_AGE, 180);
    assert.ok(
      op.bands.slow.amp < 1.15 * base.bands.slow.amp,
      `${drug} should barely move slow power: ${op.bands.slow.amp.toFixed(2)}`
    );
    assert.ok(op.detail.sedation < 0.2, `${drug} alone does not sedate`);
  }

  // It does blunt, which is the action a clinical dose has.
  const spec = (doses) =>
    createPharmacodynamics({ doses, events: [{ kind: 'intubation', t: 180 }] }).at(190);
  const bare = spec([]);
  const opioid = spec([{ drug: 'remifentanil', kind: 'bolus', t: 0, dose: 1 }]);
  assert.ok(opioid.detail.stimulus < 0.6 * bare.detail.stimulus, 'laryngoscopy blunted');
  assert.ok(opioid.detail.stimulus > 0.2 * bare.detail.stimulus, 'but not abolished');
});

test('a bolus peaks in minutes and redistributes away', () => {
  // A single exponential put propofol's effect-site peak 5.6 min after the
  // bolus and left a 12 min tail; a bolus ends by redistribution, so most of it
  // now leaves on a 2 min phase.
  const pd = createPharmacodynamics({
    doses: [
      { drug: 'propofol', kind: 'bolus', t: 0, dose: DRUGS.propofol.kinetics.refBolus }
    ]
  });
  const ce = (t) => pd.at(t).detail.ce.Propofol;
  let tPeak = 0;
  for (let t = 1; t <= 1200; t += 1) if (ce(t) > ce(tPeak)) tPeak = t;
  assert.ok(tPeak > 60 && tPeak < 240, `peak at ${tPeak}s`);
  assert.ok(Math.abs(ce(tPeak) - 1) < 0.02, 'and still peaks at the reference');
  // Half of it is gone within ten minutes of the peak, which a 12 min effect
  // compartment on its own could not do.
  assert.ok(ce(tPeak + 600) < 0.5, `ten minutes later: ${ce(tPeak + 600).toFixed(2)}`);

  // An infusion is unaffected: the step response is normalised to the same
  // steady state whatever the disposition phases are.
  const inf = createPharmacodynamics({
    doses: [{ drug: 'propofol', kind: 'infusion', t: 0, rate: 100 }]
  });
  assert.ok(Math.abs(inf.at(20000).detail.ce.Propofol - 1) < 0.02);
});

test('opioids: high-voltage delta, no suppression at any dose', () => {
  // Sebel 1981 studied fentanyl 30-70 µg/kg; ce = 1 is 30 µg/kg.
  const op = steady(
    [{ drug: 'fentanyl', kind: 'bolus', t: 0, dose: 40 }],
    AWAKE_AGE,
    600
  );
  const base = awake();
  assert.ok(op.bands.delta.amp > 1.5 * base.bands.delta.amp, 'delta up');
  assert.ok(op.bands.beta.amp < base.bands.beta.amp, 'fast activity down');
  assert.equal(op.suppression, 0, 'opioids never suppress');

  // An ordinary intraoperative dose barely moves the bands.
  const small = steady(
    [{ drug: 'fentanyl', kind: 'bolus', t: 0, dose: 2 }],
    AWAKE_AGE,
    600
  );
  assert.ok(small.bands.delta.amp < 1.2 * base.bands.delta.amp);
});

test('nitrous oxide: no alpha-slow pattern, no suppression', () => {
  const n2o = steady(
    [{ drug: 'nitrousOxide', kind: 'inhaled', t: 0, percent: 70 }],
    YOUNG
  );
  const base = awake(YOUNG);
  assert.ok(n2o.bands.alpha.amp <= base.bands.alpha.amp, 'no frontal alpha');
  assert.ok(n2o.bands.slow.amp < 1.5 * base.bands.slow.amp, 'no slow waves');
  assert.equal(n2o.suppression, 0);
});

test('age: the whole EEG is 2-3 times smaller at matched exposure', () => {
  // Purdon 2015, n = 155: 70-90 yr olds showed oscillations about 2- to 3-fold
  // smaller in amplitude than 18-38 yr olds at a stable anesthetic depth.
  const young = sevoGa(YOUNG, 1.0);
  const old = sevoGa(OLD, 1.0);
  const ratio = young.bands.slow.amp / old.bands.slow.amp;
  assert.ok(ratio > 2 && ratio < 3.5, `slow ratio ${ratio.toFixed(2)}`);

  // Alpha falls further than slow, and its peak frequency is lower.
  const alphaRatio = young.bands.alpha.amp / old.bands.alpha.amp;
  assert.ok(alphaRatio > ratio, 'alpha should lose more than slow');
  assert.ok(old.bands.alpha.freq < young.bands.alpha.freq);
});

test('age: the same dialled sevoflurane is a deeper anesthetic', () => {
  // Nickalls and Mapleson 2003: MAC falls with age, so a fixed end-tidal
  // percentage is a higher age-adjusted MAC in an older patient.
  const dose = [{ drug: 'sevoflurane', kind: 'inhaled', t: 0, percent: 1.8 }];
  const young = steady(dose, YOUNG);
  const old = steady(dose, OLD);
  assert.ok(old.detail.ceGaba > 1.3 * young.detail.ceGaba);
  assert.ok(
    old.suppression > young.suppression,
    'which is why the old patient suppresses first'
  );
});

test('burst suppression: dose dependent, earlier with age, relieved', () => {
  const deep = (ageYears, mac) => sevoGa(ageYears, mac);
  assert.equal(deep(YOUNG, 1.0).suppression, 0);
  assert.ok(deep(YOUNG, 2.0).suppression > 0.2, 'deep enough suppresses');
  // Schwerin 2024, n = 38,628: lower concentrations suppress as age rises.
  assert.ok(deep(OLD, 1.1).suppression > deep(YOUNG, 1.1).suppression);

  // Ketamine opposes it, and so does a noxious stimulus.
  const base = createPharmacodynamics({
    patient: { ageYears: OLD },
    doses: [{ drug: 'sevoflurane', kind: 'inhaled', t: 0, mac: 1.4 }]
  }).at(2400);
  const withKetamine = createPharmacodynamics({
    patient: { ageYears: OLD },
    doses: [
      { drug: 'sevoflurane', kind: 'inhaled', t: 0, mac: 1.4 },
      { drug: 'ketamine', kind: 'bolus', t: 2340, dose: 0.5 }
    ]
  }).at(2400);
  assert.ok(base.suppression > 0.1);
  assert.ok(withKetamine.suppression < base.suppression);

  const stimulated = createPharmacodynamics({
    patient: { ageYears: OLD },
    doses: [{ drug: 'sevoflurane', kind: 'inhaled', t: 0, mac: 1.4 }],
    events: [{ kind: 'incision', t: 2400 }]
  }).at(2410);
  assert.ok(stimulated.suppression < base.suppression);
});

test('events: stimulation lightens the trace, opioid blunts it', () => {
  const quiet = createPharmacodynamics({
    patient: { ageYears: YOUNG },
    doses: [{ drug: 'sevoflurane', kind: 'inhaled', t: 0, mac: 1.0 }]
  });
  const cut = createPharmacodynamics({
    patient: { ageYears: YOUNG },
    doses: [{ drug: 'sevoflurane', kind: 'inhaled', t: 0, mac: 1.0 }],
    events: [{ kind: 'incision', t: 1800 }]
  });
  const covered = createPharmacodynamics({
    patient: { ageYears: YOUNG },
    doses: [
      { drug: 'sevoflurane', kind: 'inhaled', t: 0, mac: 1.0 },
      { drug: 'fentanyl', kind: 'bolus', t: 1700, dose: 20 }
    ],
    events: [{ kind: 'incision', t: 1800 }]
  });

  const a = quiet.at(1830);
  const b = cut.at(1830);
  const c = covered.at(1830);
  assert.ok(b.bands.beta.amp > a.bands.beta.amp, 'beta rises with the stimulus');
  assert.ok(b.bands.alpha.amp < a.bands.alpha.amp, 'alpha gives way');
  const bare = b.bands.beta.amp / a.bands.beta.amp;
  const blunted = c.bands.beta.amp / quiet.at(1830).bands.beta.amp;
  assert.ok(blunted < bare, 'opioid should blunt the beta response');

  // And it wears off.
  assert.ok(cut.at(2400).bands.beta.amp < b.bands.beta.amp);
});

test('events: extubation brings back muscle artefact', () => {
  const pd = createPharmacodynamics({
    patient: { ageYears: AWAKE_AGE },
    doses: [{ drug: 'sevoflurane', kind: 'inhaled', t: 0, until: 3000, mac: 1 }],
    events: [{ kind: 'extubation', t: 3400 }]
  });
  assert.ok(pd.at(3410).emg > pd.at(3390).emg);
});

test('kinetics: reference dose peaks at one, infusion settles at one', () => {
  const bolus = createPharmacodynamics({
    doses: [
      { drug: 'propofol', kind: 'bolus', t: 0, dose: DRUGS.propofol.kinetics.refBolus }
    ]
  });
  let peak = 0;
  for (let t = 0; t < 900; t += 1) {
    peak = Math.max(peak, bolus.at(t).detail.ce.Propofol);
  }
  assert.ok(Math.abs(peak - 1) < 0.02, `bolus peak ${peak.toFixed(3)}`);

  const infusion = createPharmacodynamics({
    doses: [{ drug: 'propofol', kind: 'infusion', t: 0, rate: 100 }]
  });
  const late = infusion.at(20000).detail.ce.Propofol;
  assert.ok(Math.abs(late - 1) < 0.02, `steady state ${late.toFixed(3)}`);

  // Doubling the dose doubles the exposure: the kinetics are linear even
  // though the effect is not.
  const doubled = createPharmacodynamics({
    doses: [
      {
        drug: 'propofol',
        kind: 'bolus',
        t: 0,
        dose: 2 * DRUGS.propofol.kinetics.refBolus
      }
    ]
  });
  assert.ok(
    Math.abs(doubled.at(120).detail.ce.Propofol / bolus.at(120).detail.ce.Propofol - 2) <
      1e-9
  );
});

test('kinetics: turning an agent off washes it out', () => {
  const pd = createPharmacodynamics({
    doses: [{ drug: 'sevoflurane', kind: 'inhaled', t: 0, until: 1800, mac: 1 }]
  });
  let previous = Infinity;
  for (let t = 1900; t < 4000; t += 60) {
    const ce = pd.at(t).detail.ce.Sevoflurane;
    assert.ok(ce < previous, `not monotone at ${t}`);
    previous = ce;
  }
  assert.ok(pd.at(4000).detail.ce.Sevoflurane < 0.05);
});

test('emergence in a 90-year-old on sevoflurane, ketamine and dexmedetomidine', () => {
  // The case the simulator is meant to teach: the same emergence, but in a
  // patient whose EEG is small to start with, who has been suppressed at an
  // ordinary dialled concentration, and who has two drugs on board that pull
  // the picture in opposite directions.
  const pd = createPharmacodynamics({
    patient: { ageYears: 90, weightKg: 60 },
    doses: [
      { drug: 'propofol', kind: 'bolus', t: 0, dose: 1.0 },
      { drug: 'fentanyl', kind: 'bolus', t: 0, dose: 2 },
      { drug: 'sevoflurane', kind: 'inhaled', t: 120, until: 3300, percent: 1.6 },
      { drug: 'ketamine', kind: 'bolus', t: 1800, dose: 0.3 },
      { drug: 'dexmedetomidine', kind: 'bolus', t: 1800, dose: 0.5 },
      { drug: 'dexmedetomidine', kind: 'infusion', t: 1800, until: 3300, rate: 0.5 }
    ],
    events: [
      { kind: 'induction', t: 0 },
      { kind: 'intubation', t: 180 },
      { kind: 'incision', t: 600 },
      { kind: 'emergence', t: 3300 },
      { kind: 'extubation', t: 3900 }
    ]
  });

  const maintenance = pd.at(1500);
  const lateCase = pd.at(3200);
  const emerging = pd.at(3600);
  const nearlyAwake = pd.at(4500);

  // 1. A dialled 1.6% in a 90-year-old is over 1 age-adjusted MAC and
  //    suppresses, which is the point of the case.
  assert.ok(maintenance.detail.ceGaba > 1.0);
  // Shallow, not flat: the soft toe on the dose-response curve puts a just-over
  // threshold exposure at a few per cent of the minute, which is what
  // Morisson 2026 measured (mean SR 2.1%, max 2.6%). The teaching point is that
  // an ordinary dialled concentration suppresses this patient at all.
  assert.ok(maintenance.suppression > 0.02, 'suppressed at an ordinary dose');
  assert.ok(maintenance.suppression < 0.3, 'but shallowly');

  // 2. Emergence undoes it, in order: suppression first, then the slow waves.
  //    Compared against the late case, not against the 25 minute mark: by then
  //    the dexmedetomidine is on board and adding slow power of its own, which
  //    is the whole reason the drug is in this case.
  assert.ok(lateCase.suppression < maintenance.suppression);
  assert.equal(emerging.suppression, 0);
  assert.ok(emerging.bands.slow.amp < lateCase.bands.slow.amp);
  assert.ok(nearlyAwake.bands.slow.amp < emerging.bands.slow.amp);

  // 3. The artefacts come back and the volatile has gone, but this patient is
  //    not awake: the dexmedetomidine outlasts the sevoflurane by hours, so
  //    sedation stays high while the picture turns into spindles.
  assert.ok(nearlyAwake.detail.ceGaba < 0.1, 'the volatile has washed out');
  assert.ok(nearlyAwake.detail.sedation > 0.7, 'but the alpha-2 agonist has not');
  assert.ok(nearlyAwake.spindle > 0.7 && nearlyAwake.spindle > emerging.spindle);
  assert.ok(nearlyAwake.emg > maintenance.emg);
  // blinks do not come back while sedation is still this deep, which is what
  // the drug is for: a patient who is calm rather than one who is awake
  assert.ok(nearlyAwake.blink < 0.2);

  // 4. Dexmedetomidine outlasts the sevoflurane, so the trace becomes more
  //    spindly on the way out, not less. This is the trap the case is for:
  //    the index reads low while the patient is close to waking.
  assert.ok(nearlyAwake.spindle > maintenance.spindle);
  assert.ok(
    nearlyAwake.detail.ce.Dexmedetomidine > nearlyAwake.detail.ce.Sevoflurane
  );

  // 5. The whole trace stays small: this is a 90-year-old.
  const youngEquivalent = createPharmacodynamics({
    patient: { ageYears: 28 },
    doses: [{ drug: 'sevoflurane', kind: 'inhaled', t: 0, mac: maintenance.detail.ceGaba }]
  }).at(2400);
  assert.ok(maintenance.bands.slow.amp < youngEquivalent.bands.slow.amp / 2);
});

test('the source is pure: same t gives the same answer, in any order', () => {
  const pd = createPharmacodynamics({
    patient: { ageYears: 65 },
    doses: [
      { drug: 'propofol', kind: 'bolus', t: 0, dose: 2 },
      { drug: 'sevoflurane', kind: 'inhaled', t: 60, until: 2400, percent: 1.5 }
    ],
    events: [{ kind: 'incision', t: 300 }]
  });
  const forwards = [0, 100, 500, 1500, 3000].map((t) => pd.at(t));
  const backwards = [3000, 1500, 500, 100, 0].map((t) => pd.at(t)).reverse();
  for (let i = 0; i < forwards.length; i += 1) {
    assert.deepEqual(forwards[i], backwards[i]);
  }
});

test('every band is finite and non-negative at every time', () => {
  const pd = createPharmacodynamics({
    patient: { ageYears: 90 },
    doses: [
      { drug: 'propofol', kind: 'bolus', t: 0, dose: 3 },
      { drug: 'sevoflurane', kind: 'inhaled', t: 0, until: 1200, percent: 3 },
      { drug: 'ketamine', kind: 'bolus', t: 300, dose: 2 },
      { drug: 'dexmedetomidine', kind: 'infusion', t: 0, rate: 1.4 },
      { drug: 'remifentanil', kind: 'infusion', t: 0, rate: 0.5 },
      { drug: 'nitrousOxide', kind: 'inhaled', t: 0, until: 900, percent: 70 }
    ],
    events: [{ kind: 'incision', t: 600 }, { kind: 'retraction', t: 700 }]
  });
  for (let t = -100; t < 5000; t += 7) {
    const p = pd.at(t);
    for (const [name, band] of Object.entries(p.bands)) {
      assert.ok(Number.isFinite(band.amp) && band.amp >= 0, `${name} at ${t}`);
      assert.ok(band.freq > 0 && band.bw > 0, `${name} at ${t}`);
    }
    for (const key of ['background', 'spindle', 'suppression', 'emg', 'blink']) {
      assert.ok(Number.isFinite(p[key]) && p[key] >= 0, `${key} at ${t}`);
    }
    assert.ok(p.suppression <= 1 && p.emg <= 1 && p.blink <= 1 && p.spindle <= 1);
    assert.ok(p.bands.alpha.freq >= 8 && p.bands.alpha.freq <= 13);
  }
});

test('bad input is rejected rather than silently ignored', () => {
  assert.throws(
    () => createPharmacodynamics({ doses: [{ drug: 'thiopental', kind: 'bolus', t: 0, dose: 5 }] }),
    /unknown drug/
  );
  assert.throws(
    () => createPharmacodynamics({ doses: [{ drug: 'propofol', kind: 'inhaled', t: 0, mac: 1 }] }),
    /cannot be inhaled/
  );
  assert.throws(
    () => createPharmacodynamics({ doses: [{ drug: 'sevoflurane', kind: 'bolus', t: 0, dose: 1 }] }),
    /cannot be given as a bolus/
  );
  assert.throws(
    () => createPharmacodynamics({ doses: [{ drug: 'propofol', kind: 'puff', t: 0 }] }),
    /unknown dose kind/
  );
  assert.throws(
    () => createPharmacodynamics({ events: [{ kind: 'sneeze', t: 0 }] }).at(10),
    /unknown event/
  );
});

test('sensitivity: a standard induction suppresses the vulnerable brain only', () => {
  // Morisson 2026, n = 239 aged >= 70: 61/239 (25.5%) burst-suppressed after
  // propofol 1-1.5 mg/kg, at the same weight-based dose and the same age as
  // those who did not, reaching a lowest BIS of 34 (26-41) against 42 (38-48).
  const induction = (sensitivity) =>
    createPharmacodynamics({
      patient: { ageYears: 75, weightKg: 75, sensitivity },
      doses: [{ drug: 'propofol', kind: 'bolus', t: 0, dose: 1.3 }]
    });
  const peak = (pd) => {
    let worst = 0;
    for (let t = 0; t <= 420; t += 5) worst = Math.max(worst, pd.at(t).suppression);
    return worst;
  };
  const ordinary = induction(SENSITIVITY.normal.value);
  const vulnerable = induction(SENSITIVITY.vulnerable.value);

  assert.equal(peak(ordinary), 0, 'an ordinary patient does not suppress here');
  assert.ok(peak(vulnerable) > 0, 'the vulnerable brain does');
  // And it stays shallow: their mean SR was 2.1% and max 2.6%.
  assert.ok(peak(vulnerable) < 0.1, `shallow, not flat: ${peak(vulnerable)}`);

  // The same dose is also simply deeper, which is why the index diverges. The
  // exposure gap is the multiplier itself: 15% now that
  // PATIENT.hypnoticPotencyLog10PerYear carries the age effect this axis used
  // to stand in for.
  const at = (pd) => pd.at(180);
  assert.ok(
    Math.abs(
      at(vulnerable).detail.ceGaba /
        at(ordinary).detail.ceGaba /
        SENSITIVITY.vulnerable.value -
        1
    ) < 0.01
  );
  assert.ok(at(vulnerable).bands.slow.amp > at(ordinary).bands.slow.amp);
});

test('sensitivity is a separate axis from age', () => {
  // Age did not differ between the groups (75 vs 76, P = 0.585), so the model
  // must be able to make a young patient sensitive and an old one ordinary.
  const sevo = (ageYears, sensitivity, mac) =>
    createPharmacodynamics({
      patient: { ageYears, sensitivity },
      doses: [{ drug: 'sevoflurane', kind: 'inhaled', t: 0, mac }]
    }).at(2400);

  // A sensitive young brain suppresses at a dose an ordinary young brain does
  // not, which is what makes this an axis of its own.
  assert.equal(sevo(YOUNG, 1, 1.4).suppression, 0);
  assert.ok(sevo(YOUNG, SENSITIVITY.vulnerable.value, 1.4).suppression > 0);

  // What is NOT asserted, and was until the recalibration: that a sensitive
  // young brain suppresses where an ordinary old one does not. The age term
  // drops the threshold by 0.34 reference units over the 40 years to 90, and
  // the multiplier is now worth 15%, so age dominates by a wide margin. That
  // ordering is the honest one: Morisson 2026 found the phenotype within a
  // 70+ cohort, not that it outweighs being old.
  assert.ok(sevo(OLD, 1, 1.2).suppression > sevo(YOUNG, 1, 1.2).suppression);
});

test('suppression has a shallow toe and an unchanged deep end', () => {
  // Morisson 2026 measured the toe: a just-suppressing dose gives a few per
  // cent of the minute, not a near-flat trace.
  const sr = (mac) => sevoGa(OLD, mac).suppression;
  const threshold = SUPPRESSION.threshold.value
    - PATIENT.suppressionThresholdDropPerYear.value * (OLD - PATIENT.ageRefYears);
  assert.ok(sr(threshold + 0.05) < 0.03, 'just over threshold is single digits');
  assert.ok(sr(threshold + 0.05) > 0, 'but it is not nothing');
  assert.ok(sr(threshold + 1.0) > 0.5, 'deep is still deep');
  assert.ok(sr(threshold + 0.05) < sr(threshold + 0.2));
});

test('the awake alpha peak slows with age', () => {
  // Morisson 2026, n = 239, eyes closed, median age 76: awake alpha peak
  // 8.47 Hz (8.22-9.24) on a frontal montage. Ours should at least move.
  assert.ok(awake(80).bands.alpha.freq < awake(28).bands.alpha.freq);
  const elderly = awake(76).bands.alpha.freq;
  assert.ok(elderly >= 8 && elderly < 10, `aged awake alpha ${elderly}`);
});

test('an infusion reaches its plateau in minutes, not half-lives', () => {
  const dex = createPharmacodynamics({
    doses: [{ drug: 'dexmedetomidine', kind: 'infusion', t: 0, rate: 0.7 }]
  });
  const ce = (t) => dex.at(t).detail.ce.Dexmedetomidine;
  // the reference rate still means ce = 1, and now it gets there inside a case
  assert.ok(Math.abs(ce(20000) - 1) < 0.02, `steady state ${ce(20000).toFixed(3)}`);
  assert.ok(ce(900) > 0.6, `15 min in: ${ce(900).toFixed(3)}`);
  assert.ok(ce(1800) > 0.85, `30 min in: ${ce(1800).toFixed(3)}`);
  assert.ok(ce(60) < ce(300) && ce(300) < ce(900), 'wash-in is monotone');

  // a load gets there sooner, as it is meant to
  const loaded = createPharmacodynamics({
    doses: [
      { drug: 'dexmedetomidine', kind: 'bolus', t: 0, dose: 1 },
      { drug: 'dexmedetomidine', kind: 'infusion', t: 0, rate: 0.7 }
    ]
  });
  assert.ok(loaded.at(600).detail.ce.Dexmedetomidine > ce(600) * 1.5);

  // washout is still governed by the elimination half-life, not by the load
  const stopped = createPharmacodynamics({
    doses: [{ drug: 'dexmedetomidine', kind: 'infusion', t: 0, until: 1800, rate: 0.7 }]
  });
  const after = stopped.at(1800 + 100 * 60).detail.ce.Dexmedetomidine ?? 0;
  assert.ok(after > 0.3 && after < 0.7, `one half-life later: ${after.toFixed(3)}`);
});
