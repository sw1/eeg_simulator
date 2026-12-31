/**
 * How drugs, patient variables and case events change the frontal EEG.
 *
 * A pure source for the signal generator: build one with createPharmacodynamics
 * and ask it for params at a simulated time with .at(t). Nothing here touches
 * the DOM, holds mutable state between calls, or allocates beyond the returned
 * object, so .at() is safe to call ten times a simulated second.
 *
 *   import { createPharmacodynamics } from './pharmacodynamics.js';
 *
 *   const pd = createPharmacodynamics({
 *     patient: { ageYears: 90, weightKg: 62 },
 *     doses: [
 *       { drug: 'propofol', kind: 'bolus', t: 0, dose: 1.2 },          // mg/kg
 *       { drug: 'sevoflurane', kind: 'inhaled', t: 60, until: 3600, percent: 1.8 },
 *       { drug: 'fentanyl', kind: 'bolus', t: -60, dose: 2 }           // µg/kg
 *     ],
 *     events: [{ kind: 'intubation', t: 120 }, { kind: 'incision', t: 420 }]
 *   });
 *   pd.at(900); // -> { bands: {...}, background, spindle, suppression, emg, blink }
 *
 * WHAT THIS IS NOT. It is a teaching caricature, not a pharmacokinetic model.
 * Each drug gets one effect compartment fed by a single exponential, so there
 * is no context-sensitive accumulation: an hour of propofol washes out as fast
 * as five minutes of it. Band effects from different drugs are summed in
 * log power, which is a modelling assumption with no evidence behind it, and
 * that assumption is weakest exactly where this module is most interesting,
 * which is combined agents. See docs/pharmacodynamics.md.
 *
 * For teaching only. Not for clinical use.
 */

import {
  BANDS,
  AWAKE_BASELINE,
  DRUGS,
  PATIENT,
  EVENTS,
  AROUSAL,
  SUPPRESSION,
  SENSITIVITY,
  DEEP_ALPHA_ROLLOFF,
  BLOCK
} from './drug-parameters.js';

const LN2 = Math.LN2;

/** Rate constant, per second, from a half-life in minutes. */
const rateFromHalfLifeMin = (minutes) => LN2 / (minutes * 60);

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

/** Power ratio in dB to an amplitude ratio. Power dB, so 20, not 10. */
const dbToAmpRatio = (db) => Math.pow(10, db / 20);

/**
 * Exposure to effect. ce is in units of the exposure the source papers studied,
 * so ce = 1 returns 1 and the tabulated dB values apply as written. Saturates
 * at 2, letting "deeper than the paper" be represented without running away.
 * The Hill exponent is a modelling assumption.
 */
const HILL_GAMMA = 1.4;
function effectFromCe(ce) {
  if (ce <= 0) return 0;
  const p = Math.pow(ce, HILL_GAMMA);
  return (2 * p) / (p + 1);
}

/**
 * Disposition phases of an IV drug: the exponentials the plasma concentration
 * falls by after a bolus, as {frac, k} with frac summing to 1.
 *
 * A drug with only tHalfElim keeps the old single exponential. One that also
 * declares tHalfRedist gets a fast phase as well, which is what ends a bolus in
 * a real patient: the drug leaves the plasma for muscle and fat long before any
 * of it is metabolised. Without it the effect site peaks several minutes late
 * and nothing short of the elimination half-life can bring it down again.
 */
function phasesOf(k) {
  const slow = rateFromHalfLifeMin(k.tHalfElim.value);
  if (!k.tHalfRedist) return [{ frac: 1, k: slow }];
  const frac = k.fracRedist.value;
  return [
    { frac, k: rateFromHalfLifeMin(k.tHalfRedist.value) },
    { frac: 1 - frac, k: slow }
  ];
}

/**
 * Build the two kernels an IV drug needs, once per drug rather than per sample:
 * both scan for a normalising constant, so they are far too slow to rebuild ten
 * times a simulated second.
 *
 *   bolus(tau)     unit-peak impulse response: a bolus peaks at exactly 1
 *   step(tau)      unit step response: an infusion approaches exactly 1
 *
 * Each disposition phase reaches the effect site through the same first-order
 * lag, so the impulse response is the sum of that convolution over the phases.
 */
function makeIvKernels(k) {
  const kE0 = rateFromHalfLifeMin(k.tHalfKe0.value);
  const phases = phasesOf(k);
  const close = (p) => Math.abs(kE0 - p.k) < 1e-9;

  // Impulse response of one phase, and its running integral.
  const term = (p, t) =>
    close(p)
      ? kE0 * t * Math.exp(-kE0 * t)
      : (kE0 / (kE0 - p.k)) * (Math.exp(-p.k * t) - Math.exp(-kE0 * t));
  const integral = (p, t) =>
    close(p)
      ? (1 - (1 + kE0 * t) * Math.exp(-kE0 * t)) / kE0
      : (kE0 / (kE0 - p.k)) *
        ((1 - Math.exp(-p.k * t)) / p.k - (1 - Math.exp(-kE0 * t)) / kE0);

  const shape = (t) => {
    let sum = 0;
    for (const p of phases) sum += p.frac * term(p, t);
    return sum;
  };

  // Peak of the impulse response. Two phases give no closed form for it, so it
  // is scanned coarsely and then refined; the scan covers the slowest drug
  // here, whose peak is about 32 min in.
  let tPeak = 0;
  let peak = 0;
  for (let t = 1; t <= 7200; t += 2) {
    const v = shape(t);
    if (v > peak) {
      peak = v;
      tPeak = t;
    }
  }
  for (let t = Math.max(0, tPeak - 2); t <= tPeak + 2; t += 0.05) {
    const v = shape(t);
    if (v > peak) peak = v;
  }

  // The step response approaches the area under the impulse response, which is
  // sum(frac / k): the effect compartment delays the drug without losing any.
  let area = 0;
  for (const p of phases) area += p.frac / p.k;

  return {
    bolus: (tau) => (tau <= 0 || peak <= 0 ? 0 : shape(tau) / peak),
    step: (tau) => {
      if (tau <= 0) return 0;
      let sum = 0;
      for (const p of phases) sum += p.frac * integral(p, tau);
      return sum / area;
    }
  };
}

/**
 * Weight of the virtual loading dose that goes with a unit infusion: the bolus
 * that brings the effect site to the infusion's plateau by loadS seconds, which
 * is the plateau principle as it is actually practised. Without it an unloaded
 * infusion needs five elimination half-lives, over eight hours for
 * dexmedetomidine, so an ordered rate would mean nothing inside a case.
 *
 * It is a real dose in the model, not a reshaped step, so it decays with
 * tHalfElim like everything else and stopping the infusion still washes out at
 * the drug's own rate. It peaks above the plateau on the way, as a clinical
 * load does.
 */
function loadWeight(loadS, kernels) {
  // Match the gap where the load and the infusion together are largest, which
  // for a slow drug is the load's own peak rather than loadS itself; matching
  // at loadS alone would overshoot the plateau by a third later on.
  let worst = 0;
  for (let tau = loadS; tau <= 20 * loadS; tau += loadS / 10) {
    const k = kernels.bolus(tau);
    if (k < 1e-6) continue;
    worst = Math.max(worst, k / Math.max(1 - kernels.step(tau), 1e-6));
  }
  return worst > 0 ? 1 / worst : 0;
}

/**
 * Unit step response of two cascaded first-order lags, used for an inhaled
 * agent: the circuit and alveolar wash-in, then blood to brain.
 */
function cascadeStep(tau, k1, k2) {
  if (tau <= 0) return 0;
  if (Math.abs(k2 - k1) < 1e-9) {
    return 1 - (1 + k1 * tau) * Math.exp(-k1 * tau);
  }
  return 1 - (k2 * Math.exp(-k1 * tau) - k1 * Math.exp(-k2 * tau)) / (k2 - k1);
}

/**
 * Age-adjusted MAC for a dialled end-tidal percentage.
 * MAC falls with age; see PATIENT.macAgeExponentPerYear for the provenance.
 */
function endTidalToMac(percent, drug, ageYears) {
  const mac40 = drug.kinetics.mac40.value;
  if (drug.kinetics.ageAdjusted === false) return percent / mac40;
  const adjusted =
    mac40 *
    Math.pow(
      10,
      PATIENT.macAgeExponentPerYear.value * (ageYears - PATIENT.macAgeRefYears)
    );
  return percent / adjusted;
}

/**
 * Normalise the dose list into per-drug segment lists, once, at construction.
 * A dose is one of:
 *   { drug, kind: 'bolus',    t, dose }            dose per kg, drug's own units
 *   { drug, kind: 'infusion', t, until, rate }     rate per kg, drug's own units
 *   { drug, kind: 'inhaled',  t, until, percent }  dialled end-tidal volume %
 *   { drug, kind: 'inhaled',  t, until, mac }      dialled age-adjusted MAC
 * `until` may be omitted, meaning it runs to the end of the case.
 */
function compileDoses(doses, ageYears) {
  const byDrug = new Map();
  const END = Number.POSITIVE_INFINITY;

  for (const d of doses) {
    const drug = DRUGS[d.drug];
    if (!drug) throw new Error(`unknown drug: ${d.drug}`);

    let entry = byDrug.get(d.drug);
    if (!entry) {
      entry = { drug, boluses: [], infusions: [], inhaled: [] };
      byDrug.set(d.drug, entry);
    }

    if (d.kind === 'bolus') {
      if (drug.kinetics.kind !== 'iv') {
        throw new Error(`${d.drug} cannot be given as a bolus`);
      }
      entry.boluses.push({ t: d.t, ce: d.dose / drug.kinetics.refBolus });
    } else if (d.kind === 'infusion') {
      if (drug.kinetics.kind !== 'iv') {
        throw new Error(`${d.drug} cannot be given as an infusion`);
      }
      entry.infusions.push({
        t: d.t,
        until: d.until ?? END,
        ce: d.rate / drug.kinetics.refRate
      });
    } else if (d.kind === 'inhaled') {
      if (drug.kinetics.kind !== 'inhaled') {
        throw new Error(`${d.drug} cannot be inhaled`);
      }
      const mac =
        d.mac != null ? d.mac : endTidalToMac(d.percent, drug, ageYears);
      entry.inhaled.push({ t: d.t, until: d.until ?? END, mac });
    } else {
      throw new Error(`unknown dose kind: ${d.kind}`);
    }
  }

  // Kernels are built once per drug, not per sample; see makeIvKernels.
  for (const entry of byDrug.values()) {
    const k = entry.drug.kinetics;
    if (k.kind !== 'iv') continue;
    entry.kernels = makeIvKernels(k);
    entry.loadW = k.loadOverMin
      ? loadWeight(k.loadOverMin.value * 60, entry.kernels)
      : 0;
  }

  // An infusion is loaded only for the rate it adds: starting at 0.7 loads 0.7,
  // turning that up to 1.0 loads 0.3, and turning it down loads nothing.
  for (const entry of byDrug.values()) {
    entry.infusions.sort((a, b) => a.t - b.t);
    let running = 0;
    for (const inf of entry.infusions) {
      inf.load = Math.max(0, inf.ce - running);
      running = inf.ce;
    }
  }

  // Inhaled agents are dialled, so overlapping segments are a schedule, not a
  // sum: turn them into a step series of (time, level) changes.
  for (const entry of byDrug.values()) {
    if (entry.inhaled.length === 0) continue;
    const marks = new Set();
    for (const s of entry.inhaled) {
      marks.add(s.t);
      if (Number.isFinite(s.until)) marks.add(s.until);
    }
    const times = [...marks].sort((a, b) => a - b);
    const steps = [];
    let previous = 0;
    for (const time of times) {
      // The last segment that has started and not ended wins.
      let level = 0;
      for (const s of entry.inhaled) {
        if (s.t <= time && time < s.until) level = s.mac;
      }
      if (level !== previous) {
        steps.push({ t: time, delta: level - previous });
        previous = level;
      }
    }
    entry.steps = steps;
  }

  return byDrug;
}

/** Effect-site exposure of one drug at time t, in reference units. */
function ceAt(entry, t) {
  const k = entry.drug.kinetics;
  let ce = 0;

  if (k.kind === 'inhaled') {
    const kWash = rateFromHalfLifeMin(k.tHalfWash.value);
    const kE0 = rateFromHalfLifeMin(k.tHalfKe0.value);
    for (const s of entry.steps) {
      if (t > s.t) ce += s.delta * cascadeStep(t - s.t, kWash, kE0);
    }
    return ce > 0 ? ce : 0;
  }

  const kernels = entry.kernels;
  for (const b of entry.boluses) {
    if (t > b.t) ce += b.ce * kernels.bolus(t - b.t);
  }
  for (const inf of entry.infusions) {
    if (t <= inf.t) continue;
    let s = kernels.step(t - inf.t);
    if (t > inf.until) s -= kernels.step(t - inf.until);
    ce += inf.ce * s;
    // only the step up in rate is loaded, so turning a running infusion up
    // loads the difference and turning it down loads nothing
    if (inf.load > 0) ce += inf.load * entry.loadW * kernels.bolus(t - inf.t);
  }
  return ce > 0 ? ce : 0;
}

/** Decaying noxious stimulus from the event list. */
function stimulusAt(events, t) {
  let total = 0;
  let emg = 0;
  for (const e of events) {
    if (t <= e.t) continue;
    const spec = EVENTS[e.kind];
    if (!spec) throw new Error(`unknown event: ${e.kind}`);
    const scale = e.strength ?? 1;
    const decay = Math.exp(-(t - e.t) / spec.tauS);
    total += spec.stimulus * scale * decay;
    emg += spec.emg * scale * decay;
  }
  return { stimulus: total, emg };
}

/**
 * Build the model.
 *
 * @param {object} spec
 * @param {{ageYears?: number, weightKg?: number, sensitivity?: number}} [spec.patient]
 *   sensitivity multiplies the effect-site exposure of the GABAergic hypnotics:
 *   1 is an ordinary patient, SENSITIVITY.vulnerable the phenotype Morisson 2026
 *   describes.
 * @param {Array<object>} [spec.doses]
 * @param {Array<{kind: string, t: number, strength?: number}>} [spec.events]
 * @returns {{at: (t: number) => object, patient: object}}
 */
export function createPharmacodynamics(spec = {}) {
  const patient = {
    ageYears: 50,
    weightKg: 70,
    sensitivity: SENSITIVITY.normal.value,
    ...(spec.patient ?? {})
  };
  // Guard: a zero or negative sensitivity would silently switch the hypnotics
  // off rather than raise, and the UI writes this field directly.
  const sensitivity = Math.max(0.1, patient.sensitivity);
  const age = patient.ageYears;
  const doses = compileDoses(spec.doses ?? [], age);
  const events = spec.events ?? [];

  // Age corrections, computed once.
  const dAge = age - PATIENT.ageRefYears;
  const ampFactor = Math.pow(10, PATIENT.ampLog10PerYear.value * dAge);
  const alphaExtraFactor = Math.pow(
    10,
    PATIENT.alphaExtraLog10PerYear.value * dAge
  );
  const alphaFreqShift = PATIENT.alphaFreqHzPerYear.value * dAge;
  const hypnoticAge = Math.pow(
    10,
    PATIENT.hypnoticPotencyLog10PerYear.value * dAge
  );
  const suppressionThreshold =
    SUPPRESSION.threshold.value -
    PATIENT.suppressionThresholdDropPerYear.value * dAge;

  const entries = [...doses.values()];

  function at(t) {
    // 1. Exposure and effect, drug by drug.
    let ceGaba = 0; // GABAergic hypnotics add: MAC additivity
    let ceSuppressant = 0;
    let eKetamine = 0;
    let eDex = 0;
    let eOpioid = 0; // antinociception, which blunts a noxious stimulus
    let eOpioidEeg = 0; // the far smaller hypnotic action, which moves the bands
    let eOther = 0; // nitrous oxide and anything else non-GABAergic
    let ceSteroidal = 0; // rocuronium and vecuronium, which sugammadex reverses
    let ceOtherNmb = 0; // suxamethonium and cisatracurium, which it does not
    let eReversal = 0;
    const gabaWeights = [];
    const opioidWeights = [];
    const detail = {};

    for (const entry of entries) {
      const drug = entry.drug;
      const ce = ceAt(entry, t);
      detail[drug.label] = ce;
      if (ce <= 0) continue;

      if (drug.gabaergic) {
        // The sensitive brain reacts to the dose it was given as if it were a
        // larger one, so depth and suppression move together (Morisson 2026).
        // The old brain does the same at any given mg/kg, which is why the
        // elderly are induced with half the dose; for an inhaled agent that
        // correction is already in its age-adjusted MAC, so only the IV
        // hypnotics take it here.
        // detail.ce above keeps the pharmacokinetic exposure, not either of
        // these.
        const ceEff =
          ce * sensitivity * (drug.kinetics.kind === 'iv' ? hypnoticAge : 1);
        ceGaba += ceEff;
        gabaWeights.push({ drug, ce: ceEff });
        if (drug.suppressant) ceSuppressant += ceEff;
      } else if (drug === DRUGS.ketamine) {
        eKetamine = Math.max(eKetamine, effectFromCe(ce));
      } else if (drug === DRUGS.dexmedetomidine) {
        eDex = Math.max(eDex, effectFromCe(ce));
      } else if (drug.opioid) {
        // Two exposures, because one clinical scale cannot serve both of an
        // opioid's actions. Antinociception is close to full at the ordinary
        // doses refBolus and refRate are set to, while the slow-delta EEG
        // signature needs about fifteen times that; see eegRefMultiple.
        eOpioid += effectFromCe(ce);
        const eEeg = effectFromCe(ce / drug.eegRefMultiple.value);
        eOpioidEeg += eEeg;
        opioidWeights.push({ drug, e: eEeg });
      } else if (drug.nmb) {
        // Exposures add: suxamethonium then rocuronium is deeper block, not a
        // new kind of it.
        if (drug.nmb.steroidal) ceSteroidal += ce;
        else ceOtherNmb += ce;
      } else if (drug.reversal) {
        eReversal = Math.max(eReversal, effectFromCe(ce));
      } else {
        eOther += effectFromCe(ce);
      }
    }
    const eGaba = effectFromCe(ceGaba);

    // 1b. Neuromuscular block, which changes the recording and not the brain.
    //     Sugammadex encapsulates the aminosteroids only, so it takes
    //     rocuronium and vecuronium out of the sum and leaves the rest.
    const ceBlock =
      ceSteroidal * (1 - clamp(eReversal, 0, 1)) + ceOtherNmb;
    const blockHill = Math.pow(ceBlock / BLOCK.c50.value, BLOCK.hill.value);
    const block = ceBlock > 0 ? blockHill / (1 + blockHill) : 0;

    // 2. Noxious stimulus, blunted by opioid.
    const raw = stimulusAt(events, t);
    const stimulus =
      raw.stimulus * Math.exp(-AROUSAL.opioidBlunting.value * eOpioid);

    // 3. Band changes, in dB of power, summed across mechanisms.
    //    Ketamine attenuates the whole GABAergic signature rather than simply
    //    adding to it; see DRUGS.ketamine.gabaAttenuation.
    const ketAtten =
      1 - DRUGS.ketamine.gabaAttenuation.value * Math.min(1, eKetamine);
    const db = {};
    for (const band of BANDS) {
      let gabaDb = 0;
      if (ceGaba > 0) {
        for (const w of gabaWeights) {
          gabaDb += (w.ce / ceGaba) * w.drug.bands[band].value;
        }
        gabaDb *= eGaba;
        // Every band, not only slow, theta and alpha. Two reasons, both from
        // the papers. Slow and delta are one band in Akeju 2016 and in Akeju
        // 2014, so attenuating slow while leaving delta alone was an artefact
        // of this model's finer band split: an adjunct dose used to pile its
        // own +3.9 dB onto an untouched volatile delta and drive the index the
        // wrong way. And the GABAA arm of Akeju 2016 reports ketamine
        // *producing* 13-40 Hz oscillations on top of a volatile, which in
        // this model is the volatile's own beta and gamma deficit being
        // relieved: those entries are negative, so the same factor lifts them
        // back towards awake. One mechanism, one coefficient, six bands.
        gabaDb *= ketAtten;
      }
      // Each opioid carries its own table. They used to share fentanyl's, which
      // gave an ordinary remifentanil bolus the EEG of a 30 µg/kg fentanyl load.
      let opioidDb = 0;
      for (const w of opioidWeights) opioidDb += w.e * w.drug.bands[band].value;

      db[band] =
        gabaDb +
        eKetamine * DRUGS.ketamine.bands[band].value +
        eDex * DRUGS.dexmedetomidine.bands[band].value +
        opioidDb +
        eOther * DRUGS.nitrousOxide.bands[band].value +
        stimulus * AROUSAL.bandsPerUnit[band].value;
    }

    // Deep GABAergic anesthesia costs alpha before suppression proper.
    if (ceGaba > 1) {
      db.alpha += DEEP_ALPHA_ROLLOFF.value * Math.min(1, ceGaba - 1);
    }

    // 4. Burst suppression. Only the GABAergic agents drive it; ketamine and a
    //    noxious stimulus both bring bursts back.
    let suppression = 0;
    const over = ceSuppressant - suppressionThreshold;
    if (over > 0) {
      // Soft toe: just over the threshold gives a few per cent suppressed, as
      // measured, while the deep end is left where it was.
      const soft = (over * over) / (over + SUPPRESSION.toe.value);
      suppression =
        SUPPRESSION.max.value * Math.tanh(SUPPRESSION.steepness.value * soft);
      suppression *= 1 - DRUGS.ketamine.suppressionRelief.value * Math.min(1, eKetamine);
      suppression *= 1 - AROUSAL.suppressionRelief.value * Math.min(1, stimulus);
    }

    // 5. Where the alpha / spindle peak sits, and how much it waxes and wanes.
    //    Weighted by how much each drug is contributing to the alpha band.
    let freqNum = 0;
    let freqDen = 0;
    let spindleNum = 0;
    const addAlpha = (drug, weight) => {
      if (weight <= 0) return;
      const contribution = weight * Math.max(0, drug.bands.alpha.value);
      freqNum += contribution * drug.alphaFreq.value;
      freqDen += contribution;
      spindleNum += contribution * drug.spindle.value;
    };
    for (const w of gabaWeights) addAlpha(w.drug, (w.ce / ceGaba) * eGaba);
    addAlpha(DRUGS.dexmedetomidine, eDex);
    // Clamped to the generator's alpha band: dexmedetomidine spindles sit at
    // its upper edge and an aged alpha peak at its lower one.
    const alphaFreq =
      freqDen > 0
        ? clamp(freqNum / freqDen + alphaFreqShift, 8, 13)
        // The awake alpha peak slows with age too, not only the anesthetised
        // one. Morisson 2026 measured 8.47 Hz (8.22-9.24) awake, eyes closed,
        // in a cohort of median age 76, where this gives 9.5; see the docs for
        // why the montage makes their figure a lower bound rather than a target.
        : clamp(AWAKE_BASELINE.bands.alpha.freq + alphaFreqShift, 8, 13);
    const spindle = freqDen > 0 ? clamp(spindleNum / freqDen, 0, 1) : 0;

    // 6. Sedation, for the muscle and blink artefacts a resident uses to tell
    //    an awake trace from an anesthetised one. All assumption.
    const sedation = clamp(
      // The opioid term uses the hypnotic exposure, not the antinociceptive
      // one: a 2 µg/kg fentanyl does not close anyone's eyes, a 30 µg/kg load
      // does.
      0.9 * eGaba +
        0.7 * eKetamine +
        0.8 * eDex +
        0.6 * eOpioidEeg +
        0.5 * eOther,
      0,
      1
    );

    // 7. Assemble, converting dB of power to µV RMS and applying age.
    const bands = {};
    for (const band of BANDS) {
      const base = AWAKE_BASELINE.bands[band];
      let amp = base.amp * dbToAmpRatio(db[band]) * ampFactor;
      if (band === 'alpha') {
        amp *= alphaExtraFactor;
        // The generator reads alpha amp as the RMS at the top of a spindle, so
        // a waxing and waning alpha of the same mean power needs a higher peak.
        // The band dB figures above are sustained-equivalent, so convert.
        amp /= 1 - 0.6 * spindle;
      }
      bands[band] = {
        amp,
        freq: band === 'alpha' ? alphaFreq : base.freq,
        bw: base.bw
      };
    }

    return {
      bands,
      background: AWAKE_BASELINE.background * (1 - 0.6 * sedation) * ampFactor,
      spindle,
      suppression: clamp(suppression, 0, 1),
      // Block multiplies both, and nothing else. A paralysed patient grimaces
      // at nothing and blinks at nothing, however awake they are and however
      // hard the surgeon is pulling.
      emg: clamp(
        Math.max(
          AWAKE_BASELINE.emg * (1 - sedation) + AROUSAL.emgGain.value * raw.emg,
          // ketamine holds muscle tone up; see DRUGS.ketamine.emgFloor
          AWAKE_BASELINE.emg *
            DRUGS.ketamine.emgFloor.value *
            Math.min(1, eKetamine)
        ) *
          (1 - block),
        0,
        1
      ),
      blink: clamp(AWAKE_BASELINE.blink * (1 - 1.6 * sedation) * (1 - block), 0, 1),
      /**
       * Not part of the generator's contract: effect-site exposure per drug, a
       * sedation score and the stimulus, so the UI can label what it is
       * showing and the tests can assert on the kinetics directly.
       */
      detail: { ce: detail, sedation, stimulus, ceGaba, block }
    };
  }

  return { at, patient };
}

export { BANDS, DRUGS, EVENTS, SENSITIVITY };
export default createPharmacodynamics;
