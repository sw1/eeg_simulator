/**
 * Drug, age and event parameters for the EEG model.
 *
 * Every number here carries a `src` tag so the provenance is visible at the
 * point of use rather than only in the docs:
 *
 *   'measured'   a value reported in a paper listed in docs/pharmacodynamics.md
 *   'opinion'    expert opinion: Steve's teaching guide, or a review article
 *   'assumption' a modelling choice, not measured; chosen so the simulated
 *                picture matches the described qualitative pattern
 *
 * Band effects are given in dB of POWER relative to the awake baseline, at a
 * reference exposure of ce = 1 (see pharmacodynamics.js for what ce means).
 * The source papers report power in dB, so dB is the native unit here; the
 * conversion to the µV RMS amplitudes the generator wants happens in one
 * place, in pharmacodynamics.js.
 *
 * Teaching model. Not a clinical pharmacokinetic simulator.
 */

/** Bands, in the generator's order. */
export const BANDS = ['slow', 'delta', 'theta', 'alpha', 'beta', 'gamma'];

/**
 * Awake frontal baseline, µV RMS per band, plus 1/f background.
 *
 * src: assumption, and the only place an absolute amplitude is set. The papers
 * report power changes in dB relative to their own baseline, never absolute µV,
 * so no absolute scale can be sourced from them. These are exactly the AWAKE
 * preset in src/states.js, which was hand-set for a middle-aged adult to match
 * the patterns in eeg.docx, so the drug model and the preset states start from
 * the same picture. Shift them together to rescale the display without changing
 * any drug's relative signature.
 *
 * The agreement is reassuring rather than circular: the preset's surgical-depth
 * values imply +13.4 dB of slow power and +8.5 dB of alpha over its awake
 * values, against the +13 dB and +8 dB used here, which were taken from
 * Akeju 2014 and set before that preset was read.
 */
export const AWAKE_BASELINE = {
  bands: {
    slow: { amp: 3.0, freq: 0.6, bw: 0.2 },
    delta: { amp: 3.0, freq: 2.0, bw: 0.6 },
    theta: { amp: 2.5, freq: 6.0, bw: 0.8 },
    alpha: { amp: 3.0, freq: 10.0, bw: 0.9 },
    beta: { amp: 4.5, freq: 20.0, bw: 3.5 },
    gamma: { amp: 3.0, freq: 36.0, bw: 3.0 }
  },
  background: 2.0,
  emg: 0.45,
  blink: 0.5,
  spindle: 0.0
};

/**
 * Per-drug kinetics and EEG effect.
 *
 * kinetics
 *   kind        'iv' (bolus and/or infusion) or 'inhaled' (dialled MAC)
 *   refBolus    the bolus dose, per kg, that peaks at ce = 1
 *   refRate     the infusion rate, per kg, that reaches ce = 1 at steady state
 *   loadOverMin how long an infusion takes to reach that steady state. An
 *               unloaded infusion of a drug with a long half-life needs five
 *               of them, which for dexmedetomidine is over eight hours, so an
 *               ordered rate would never mean anything in a one-hour case.
 *               Clinically an infusion is loaded, and this is the plateau
 *               principle in one number: the gap to steady state closes over
 *               roughly this many minutes. Washout still follows tHalfElim.
 *   tHalfRedist fast disposition half-life, minutes, for an IV drug whose bolus
 *               is ended by redistribution rather than metabolism. Optional; a
 *               drug without it keeps one exponential.
 *   fracRedist  the fraction of a bolus that leaves by that fast phase.
 *   tHalfElim   effect-site decay half-life, minutes: how fast ce falls after
 *               a bolus. Lumps redistribution and elimination into one
 *               exponential, which is wrong in detail but right in direction.
 *   tHalfKe0    plasma-to-effect-site equilibration half-life, minutes: the lag
 *               between giving the drug and seeing the EEG change.
 *   tHalfWash   inhaled only: end-tidal wash-in / wash-out half-life, minutes.
 *
 * bands         dB of power change at ce = 1, relative to awake
 * alphaFreq     where this drug puts the alpha/spindle peak, Hz
 * eegRefMultiple  opioids only: how many reference exposures it takes for the
 *               tabulated band effects to apply. An opioid's analgesia and its
 *               EEG signature are three orders of dose apart, so refBolus and
 *               refRate are set to the clinical analgesic dose and this says
 *               how far above that the slow-delta picture lives.
 * suppressant   does this drug produce burst suppression at all
 * gabaergic     does ketamine's measured antagonism of the alpha/slow/theta
 *               pattern apply to it
 */
// For a drug with no cortical effect at all. Frozen so a later edit cannot
// change every one of them at once by accident.
const ZERO_BANDS = Object.freeze({
  slow: { value: 0.0, src: 'opinion' },
  delta: { value: 0.0, src: 'opinion' },
  theta: { value: 0.0, src: 'opinion' },
  alpha: { value: 0.0, src: 'opinion' },
  beta: { value: 0.0, src: 'opinion' },
  gamma: { value: 0.0, src: 'opinion' }
});

export const DRUGS = {
  propofol: {
    label: 'Propofol',
    kinetics: {
      kind: 'iv',
      // The bolus that peaks at ce = 1, i.e. at reference general anesthesia,
      // in a 50-year-old. It was 2.0 mg/kg, which left an ordinary elderly
      // induction of 1.3 mg/kg peaking at 0.65 and reading an index in the
      // sixties where Morisson 2026 measured a lowest BIS of 42. With
      // PATIENT.hypnoticPotencyLog10PerYear now carrying the age effect, 1.65
      // is the value at which 2.2 mg/kg in a young adult and 1.3 mg/kg at
      // 75 yr both land at reference depth. src: assumption.
      refBolus: 1.65, // mg/kg
      refRate: 100, // µg/kg/min
      loadOverMin: { value: 10, src: 'assumption' },
      tHalfElim: { value: 12, src: 'assumption' },
      tHalfRedist: { value: 2.0, src: 'assumption' },
      fracRedist: { value: 0.85, src: 'assumption' },
      tHalfKe0: { value: 1.7, src: 'assumption' }
    },
    // Akeju 2014 Anesthesiology: propofol maintenance alpha peak 10.3 ± 1.1 Hz,
    // peak power 2.1 ± 4.3 dB; large slow power; alpha coherence 0.71 ± 0.1.
    // Akeju 2014 also gives slow power 13.2 ± 2.4 dB in propofol GA vs
    // -2.5 ± 3.5 dB during propofol sedation, which is where the slow figure
    // below comes from.
    bands: {
      slow: { value: 13.0, src: 'measured' },
      delta: { value: 10.0, src: 'assumption' },
      theta: { value: 2.0, src: 'assumption' },
      alpha: { value: 8.0, src: 'assumption' },
      beta: { value: -8.0, src: 'assumption' },
      gamma: { value: -14.0, src: 'assumption' }
    },
    alphaFreq: { value: 10.3, src: 'measured' },
    spindle: { value: 0.15, src: 'assumption' },
    suppressant: true,
    gabaergic: true
  },

  sevoflurane: {
    label: 'Sevoflurane',
    kinetics: {
      kind: 'inhaled',
      // MAC at age 40, volume %. Standard clinical reference values, used to
      // turn a dialled end-tidal % into age-adjusted MAC; taken as given, not
      // verified against a primary source here.
      mac40: { value: 2.05, src: 'opinion' },
      tHalfWash: { value: 2.0, src: 'assumption' },
      // Olofsen 2002 Anesthesiology: sevoflurane t1/2ke0 1.91 ± 0.26 min from
      // the 95% spectral edge, n = 36.
      tHalfKe0: { value: 1.91, src: 'measured' }
    },
    // Akeju 2014 Anesthesiology, n = 30 each: sevoflurane alpha peak 9.2 ± 0.84
    // Hz, peak power 4.3 ± 3.5 dB; higher theta (4-8 Hz) and beta (12-25 Hz)
    // power than propofol at similar slow and alpha power; a theta coherence
    // peak at 4.9 ± 0.6 Hz that propofol does not have.
    bands: {
      slow: { value: 13.0, src: 'measured' },
      delta: { value: 10.0, src: 'assumption' },
      theta: { value: 7.0, src: 'measured' },
      alpha: { value: 8.0, src: 'assumption' },
      // Only the direction is measured: sevoflurane carries more beta power
      // than propofol (Akeju 2014). The absolute figures are assumptions, and
      // they were 4 dB and 3 dB clear of propofol's, which put 20-45 Hz power
      // high enough that a volatile alone read about 10 index points lighter
      // than propofol at the same effect-site exposure: 1.9% at age 50 read 58
      // and 1.5% in a 90-year-old read 59, against the 46.2 Morisson 2026
      // measured at 1.00 age-adjusted MAC in that age group. Narrowed to 1 dB,
      // which keeps the measured ordering while leaving the bulk of the
      // sevoflurane-versus-propofol difference where it is measured, in theta.
      beta: { value: -7.0, src: 'assumption' },
      gamma: { value: -13.0, src: 'assumption' }
    },
    alphaFreq: { value: 9.2, src: 'measured' },
    spindle: { value: 0.15, src: 'assumption' },
    suppressant: true,
    gabaergic: true
  },

  isoflurane: {
    label: 'Isoflurane',
    kinetics: {
      kind: 'inhaled',
      mac40: { value: 1.17, src: 'opinion' },
      tHalfWash: { value: 2.5, src: 'assumption' },
      tHalfKe0: { value: 2.5, src: 'assumption' }
    },
    // Akeju 2016 Clin Neurophysiol (GABAA): isoflurane and desflurane both show
    // large slow oscillations and coherent frontal alpha and theta, like
    // sevoflurane. n = 10 and n = 9. Treated as sevoflurane-like; the small
    // numeric differences below are not measured.
    bands: {
      slow: { value: 13.0, src: 'measured' },
      delta: { value: 10.0, src: 'assumption' },
      theta: { value: 7.0, src: 'measured' },
      alpha: { value: 8.0, src: 'assumption' },
      beta: { value: -7.0, src: 'assumption' },
      gamma: { value: -13.0, src: 'assumption' }
    },
    alphaFreq: { value: 9.0, src: 'assumption' },
    spindle: { value: 0.15, src: 'assumption' },
    suppressant: true,
    gabaergic: true
  },

  desflurane: {
    label: 'Desflurane',
    kinetics: {
      kind: 'inhaled',
      mac40: { value: 6.6, src: 'opinion' },
      tHalfWash: { value: 1.2, src: 'assumption' },
      tHalfKe0: { value: 1.8, src: 'assumption' }
    },
    bands: {
      slow: { value: 13.0, src: 'measured' },
      delta: { value: 10.0, src: 'assumption' },
      theta: { value: 7.0, src: 'measured' },
      alpha: { value: 8.0, src: 'assumption' },
      beta: { value: -7.0, src: 'assumption' },
      gamma: { value: -13.0, src: 'assumption' }
    },
    alphaFreq: { value: 9.2, src: 'assumption' },
    spindle: { value: 0.15, src: 'assumption' },
    suppressant: true,
    gabaergic: true
  },

  ketamine: {
    label: 'Ketamine',
    kinetics: {
      kind: 'iv',
      refBolus: 1.5, // mg/kg, the induction range Akeju 2016 studied
      refRate: 20, // µg/kg/min
      loadOverMin: { value: 10, src: 'assumption' },
      tHalfElim: { value: 14, src: 'assumption' },
      tHalfRedist: { value: 3, src: 'assumption' },
      fracRedist: { value: 0.6, src: 'assumption' },
      tHalfKe0: { value: 1.0, src: 'assumption' }
    },
    // Akeju 2016 Clin Neurophysiol, n = 12, full text read. Peak median power
    // difference vs awake baseline during the beta/gamma stable pattern that
    // follows induction: slow-delta +3.9 dB [3.0, 4.9] at 3.9 Hz, theta
    // +5.4 dB [4.4, 6.4] at 4.4 Hz, beta -5.7 dB [-6.5, -4.7] at 18.1 Hz,
    // gamma +1.8 dB [0.7, 2.8] at 39.5 Hz. Power was reduced across
    // 9.2-26.9 Hz, i.e. there is no alpha peak.
    // The transient "gamma burst" right after the bolus is larger still:
    // slow-delta +6.9 dB and gamma +7.5 dB. Not modelled as a separate state.
    bands: {
      slow: { value: 3.9, src: 'measured' },
      delta: { value: 3.9, src: 'measured' },
      theta: { value: 5.4, src: 'measured' },
      alpha: { value: -5.0, src: 'measured' },
      beta: { value: -5.7, src: 'measured' },
      gamma: { value: 1.8, src: 'measured' }
    },
    alphaFreq: { value: 10.0, src: 'assumption' }, // no alpha peak; unused
    spindle: { value: 0.0, src: 'measured' },
    suppressant: false,
    gabaergic: false,
    /**
     * Ketamine on top of a GABAergic agent does not simply add. Akeju 2016
     * Clin Neurophysiol (GABAA) found that adding ketamine to isoflurane or
     * desflurane produced beta/gamma (13-40 Hz) oscillations and
     * "significantly reduced" the slow, theta and alpha power the volatile had
     * produced. The direction is measured; the size is not, so the fraction
     * below is a modelling assumption. n = 9 and n = 10 per pair, retrospective.
     */
    gabaAttenuation: { value: 0.55, src: 'assumption' },
    /** NMDA antagonism opposes burst suppression. Direction only. */
    suppressionRelief: { value: 0.5, src: 'assumption' },
    /**
     * Ketamine does not relax anyone. It preserves and often raises muscle
     * tone, with hypertonus and purposeless movement, so the frontalis keeps
     * firing at doses where propofol has long since silenced it. That is part
     * of why an index reads high under ketamine, and it is the reason this
     * floor exists: without it, the muscle term in the index would read an
     * unparalysed ketamine patient the way it reads a paralysed awake one,
     * which is wrong in both directions. The number is a fraction of the awake
     * muscle level and it is a modelling assumption; sugammadex-grade block
     * still multiplies it to nothing, as it should.
     */
    emgFloor: { value: 0.45, src: 'assumption' }
  },

  dexmedetomidine: {
    label: 'Dexmedetomidine',
    kinetics: {
      kind: 'iv',
      refBolus: 1.0, // µg/kg over 10 min, the loading dose Akeju 2014 used
      refRate: 0.7, // µg/kg/h, the maintenance rate Akeju 2014 used
      loadOverMin: { value: 15, src: 'assumption' },
      tHalfElim: { value: 100, src: 'assumption' },
      tHalfRedist: { value: 6, src: 'assumption' },
      fracRedist: { value: 0.5, src: 'assumption' },
      tHalfKe0: { value: 8, src: 'assumption' }
    },
    // Akeju 2014 Anesthesiology, n = 9 dexmedetomidine vs n = 8 propofol,
    // 18-36 yr: spindles with maximum power and coherence at about 13 Hz
    // (power -10.8 ± 3.6 dB, coherence 0.8 ± 0.08), against propofol's frontal
    // alpha at about 11 Hz (power 1.1 ± 4.5 dB). Slow power under
    // dexmedetomidine was -0.4 ± 3.1 dB, far below propofol GA's 13.2 ± 2.4 dB:
    // this is the quantitative form of "indices read low but it is not as deep".
    // Akeju 2018 Clin Neurophysiol (abstract only, 10 volunteers) reports that
    // dexmedetomidine promotes stage N3 sleep, the basis for treating the
    // pattern as sleep-like.
    bands: {
      slow: { value: 8.0, src: 'measured' },
      delta: { value: 7.0, src: 'assumption' },
      theta: { value: 1.0, src: 'assumption' },
      // Tension worth knowing about. Akeju 2014's reported figures put the
      // dexmedetomidine spindle about 12 dB below propofol's alpha in power,
      // which if taken literally would leave no visible spindle hump at all,
      // contradicting every dexmedetomidine spectrogram including the ones in
      // eeg.docx. The two numbers are not strictly comparable (different bands,
      // and their sedation was lighter than propofol general anesthesia), so
      // this follows the spectrograms: a clear hump, distinctly smaller than
      // propofol's alpha, which is +8 dB here. Hence assumption, not measured.
      alpha: { value: 6.0, src: 'assumption' },
      // Akeju 2014 reports the spindle peak, not the fast bands. These are
      // assumptions, set so that the simulated index reads low, as it does
      // clinically on dexmedetomidine.
      beta: { value: -8.0, src: 'assumption' },
      gamma: { value: -12.0, src: 'assumption' }
    },
    alphaFreq: { value: 13.0, src: 'measured' },
    spindle: { value: 0.85, src: 'measured' },
    suppressant: false,
    gabaergic: false
  },

  fentanyl: {
    label: 'Fentanyl',
    kinetics: {
      kind: 'iv',
      // An ordinary intraoperative bolus and rate. These were 30 µg/kg and
      // 0.5 µg/kg/min, the high-dose cardiac exposure Sebel 1981 studied, so
      // ce = 1 meant a dose nobody gives and an ordinary one blunted nothing.
      // The EEG signature still belongs to that high exposure; see
      // eegRefMultiple below.
      refBolus: 2, // µg/kg
      refRate: 0.03, // µg/kg/min
      loadOverMin: { value: 10, src: 'assumption' },
      tHalfElim: { value: 30, src: 'assumption' },
      tHalfRedist: { value: 3, src: 'assumption' },
      fracRedist: { value: 0.7, src: 'assumption' },
      tHalfKe0: { value: 5, src: 'assumption' }
    },
    // Sebel 1981 Anesthesiology, n = 39, abstract only: fentanyl 30-70 µg/kg
    // during cardiac surgery gives "high-voltage slow delta waves", with no
    // awareness and no report of burst suppression. Nitrous oxide did not
    // change the EEG response to fentanyl.
    // These are the bands of that 30 µg/kg exposure, which is eegRefMultiple
    // times the 2 µg/kg reference dose, so an ordinary intraoperative bolus
    // moves them very little. That is the intended behaviour, and it is now
    // separate from the blunting of a noxious stimulus, which an ordinary dose
    // does do.
    bands: {
      slow: { value: 8.0, src: 'opinion' },
      delta: { value: 9.0, src: 'measured' },
      theta: { value: 2.0, src: 'assumption' },
      alpha: { value: -2.0, src: 'assumption' },
      beta: { value: -6.0, src: 'measured' },
      gamma: { value: -6.0, src: 'assumption' }
    },
    alphaFreq: { value: 9.0, src: 'assumption' },
    spindle: { value: 0.0, src: 'assumption' },
    /** 30 µg/kg, Sebel 1981's exposure, over the 2 µg/kg reference dose. */
    eegRefMultiple: { value: 15, src: 'measured' },
    suppressant: false,
    gabaergic: false,
    opioid: true
  },

  remifentanil: {
    label: 'Remifentanil',
    kinetics: {
      kind: 'iv',
      refBolus: 1.0, // µg/kg
      refRate: 0.25, // µg/kg/min
      loadOverMin: { value: 5, src: 'assumption' },
      // No redistribution phase: plasma esterases clear remifentanil as fast as
      // redistribution would, which is the whole point of the drug, so one
      // 4 min exponential already behaves like the fast phase of the others.
      tHalfElim: { value: 4, src: 'assumption' },
      tHalfKe0: { value: 1.2, src: 'assumption' }
    },
    // Olofsen 2002 Anesthesiology, n = 36: remifentanil at 8 ng/ml raised the
    // sevoflurane C50 for spectral edge by 80% and cut E_MIN by 80%, but did
    // not change the sevoflurane C50 derived from BIS. So the main modelled
    // action is antinociception, not a band signature of its own.
    //
    // The high-dose signature is fentanyl's, because what little is published
    // is a class effect of mu agonism rather than anything specific to one
    // molecule, and the two are roughly equipotent per microgram. The whole
    // table used to be dead code: pharmacodynamics.js applied fentanyl's bands
    // to every opioid, which with a reference dose of 1 µg/kg gave an ordinary
    // remifentanil bolus the EEG of a 30 µg/kg fentanyl load and dropped the
    // index into the sixties on remifentanil alone. Direction and rough size
    // from Sebel 1981; equipotency is an assumption.
    bands: {
      slow: { value: 8.0, src: 'opinion' },
      delta: { value: 9.0, src: 'measured' },
      theta: { value: 2.0, src: 'assumption' },
      alpha: { value: -2.0, src: 'assumption' },
      beta: { value: -6.0, src: 'measured' },
      gamma: { value: -6.0, src: 'assumption' }
    },
    alphaFreq: { value: 9.5, src: 'assumption' },
    spindle: { value: 0.0, src: 'assumption' },
    /**
     * 15 µg/kg over the 1 µg/kg reference dose. Taken as fentanyl's 30 over 2,
     * on the same equipotency assumption as the bands; no study gives the EEG
     * of a remifentanil dose that large, and nobody boluses one.
     */
    eegRefMultiple: { value: 15, src: 'assumption' },
    suppressant: false,
    gabaergic: false,
    opioid: true
  },

  nitrousOxide: {
    label: 'Nitrous oxide',
    kinetics: {
      kind: 'inhaled',
      // Nitrous oxide MAC is above 100%, so 70% inspired is about 0.67 MAC.
      mac40: { value: 104, src: 'opinion' },
      ageAdjusted: false,
      tHalfWash: { value: 1.0, src: 'assumption' },
      tHalfKe0: { value: 1.0, src: 'assumption' }
    },
    // Hight 2020 Can J Anaesth (review, abstract only) states that nitrous
    // oxide, like ketamine, is not associated with the alpha-spindle plus slow
    // wave pattern. Sebel 1981 found nitrous oxide did not change the fentanyl
    // EEG. Treated as near-silent on the frontal bands, with no alpha and no
    // burst suppression.
    bands: {
      slow: { value: 1.0, src: 'assumption' },
      delta: { value: 1.0, src: 'assumption' },
      theta: { value: 1.0, src: 'assumption' },
      alpha: { value: -2.0, src: 'opinion' },
      beta: { value: 1.0, src: 'assumption' },
      gamma: { value: 1.0, src: 'assumption' }
    },
    alphaFreq: { value: 10.0, src: 'assumption' },
    spindle: { value: 0.0, src: 'assumption' },
    suppressant: false,
    gabaergic: false
  },

  // Neuromuscular blocking drugs. Every band entry is zero and that is the
  // whole clinical point: a quaternary ammonium compound does not cross the
  // blood-brain barrier in any clinically meaningful amount, so the cortical
  // eeg is untouched. What changes is the recording: the frontalis muscle
  // stops contributing, the eyes stop blinking, and the monitor's own numbers
  // move even though the brain has not. src for every band is 'opinion',
  // standard pharmacology rather than a paper that measured it here.
  //
  // refBolus is the ordinary intubating dose, so ce = 1 means "an intubating
  // dose is at its peak". tHalfKe0 is set from the published time to maximum
  // block at that dose and tHalfElim from its clinical duration; both are
  // single exponentials standing in for a real NMB pharmacodynamic model, so
  // they are tagged assumption even where the clinical numbers behind them are
  // textbook.
  rocuronium: {
    label: 'Rocuronium',
    kinetics: {
      kind: 'iv',
      refBolus: 0.6, // mg/kg, the usual intubating dose
      refRate: 10, // µg/kg/min, a maintenance infusion
      loadOverMin: { value: 5, src: 'assumption' },
      tHalfElim: { value: 30, src: 'assumption' },
      tHalfRedist: { value: 8, src: 'assumption' },
      fracRedist: { value: 0.4, src: 'assumption' },
      tHalfKe0: { value: 2.0, src: 'assumption' }
    },
    bands: ZERO_BANDS,
    alphaFreq: { value: 10.0, src: 'opinion' },
    spindle: { value: 0.0, src: 'opinion' },
    suppressant: false,
    gabaergic: false,
    nmb: { steroidal: true }
  },

  suxamethonium: {
    label: 'Suxamethonium',
    kinetics: {
      kind: 'iv',
      refBolus: 1.0, // mg/kg
      refRate: 50,
      loadOverMin: { value: 2, src: 'assumption' },
      // Plasma cholinesterase ends it in minutes, and sugammadex does nothing
      // to it, which is the reason it is in the list at all.
      tHalfElim: { value: 3, src: 'assumption' },
      tHalfKe0: { value: 0.5, src: 'assumption' }
    },
    bands: ZERO_BANDS,
    alphaFreq: { value: 10.0, src: 'opinion' },
    spindle: { value: 0.0, src: 'opinion' },
    suppressant: false,
    gabaergic: false,
    nmb: { steroidal: false }
  },

  vecuronium: {
    label: 'Vecuronium',
    kinetics: {
      kind: 'iv',
      refBolus: 0.1, // mg/kg
      refRate: 1.5,
      loadOverMin: { value: 5, src: 'assumption' },
      tHalfElim: { value: 35, src: 'assumption' },
      tHalfRedist: { value: 8, src: 'assumption' },
      fracRedist: { value: 0.4, src: 'assumption' },
      tHalfKe0: { value: 2.5, src: 'assumption' }
    },
    bands: ZERO_BANDS,
    alphaFreq: { value: 10.0, src: 'opinion' },
    spindle: { value: 0.0, src: 'opinion' },
    suppressant: false,
    gabaergic: false,
    nmb: { steroidal: true }
  },

  cisatracurium: {
    label: 'Cisatracurium',
    kinetics: {
      kind: 'iv',
      refBolus: 0.15, // mg/kg
      refRate: 1.5,
      loadOverMin: { value: 8, src: 'assumption' },
      // Hofmann elimination, so no sugammadex and no organ dependence.
      tHalfElim: { value: 45, src: 'assumption' },
      tHalfRedist: { value: 12, src: 'assumption' },
      fracRedist: { value: 0.35, src: 'assumption' },
      tHalfKe0: { value: 4.0, src: 'assumption' }
    },
    bands: ZERO_BANDS,
    alphaFreq: { value: 10.0, src: 'opinion' },
    spindle: { value: 0.0, src: 'opinion' },
    suppressant: false,
    gabaergic: false,
    nmb: { steroidal: false }
  },

  sugammadex: {
    label: 'Sugammadex',
    kinetics: {
      kind: 'iv',
      refBolus: 2.0, // mg/kg, the dose for reappearance of the second twitch
      refRate: 100,
      loadOverMin: { value: 2, src: 'assumption' },
      // It encapsulates rather than competes, so the effect is fast and does
      // not wear off over the span of a teaching case.
      tHalfElim: { value: 120, src: 'assumption' },
      // 4 mg/kg from deep block restores a train-of-four ratio of 0.9 in about
      // two to three minutes, and this is set so the muscle comes back over
      // roughly that span rather than instantly.
      tHalfKe0: { value: 1.3, src: 'assumption' }
    },
    bands: ZERO_BANDS,
    alphaFreq: { value: 10.0, src: 'opinion' },
    spindle: { value: 0.0, src: 'opinion' },
    suppressant: false,
    gabaergic: false,
    // Only the aminosteroids. Giving it after suxamethonium or cisatracurium
    // does nothing, and a resident should be able to see that here.
    reversal: { steroidalOnly: true }
  }
};

/**
 * How effect-site exposure of a blocking drug becomes loss of frontalis
 * muscle on the recording. A Hill curve on the summed exposure, where ce = 1
 * is an intubating dose at its peak.
 *
 * c50 below 1 is deliberate: by the time the thumb has stopped twitching the
 * facial muscles are well blocked, and Schuller 2015 measured BIS falling in
 * two stages, an early step and then a sharp drop minutes later, which a steep
 * curve on a rising effect-site exposure reproduces. Both numbers are
 * hand-set; no one has published a dose-response curve for frontalis emg
 * against a monitor's number.
 */
export const BLOCK = {
  c50: { value: 0.45, src: 'assumption' },
  hill: { value: 3.5, src: 'assumption' }
};

/**
 * Patient variables.
 *
 * ageRefYears is the midpoint of Purdon 2015's young group (18-38 yr); all age
 * effects are expressed relative to it, so a 28-year-old gets no age
 * correction.
 */
export const PATIENT = {
  /**
   * The age at which no age correction is applied, matching the middle-aged
   * adult that the src/states.js presets were hand-set for. Purdon 2015's own
   * comparison is 18-38 against 70-90, so the per-year slopes below are
   * anchored to that 52-year span and then re-centred here.
   */
  ageRefYears: 50,

  /**
   * Overall amplitude falls with age. Purdon 2015 BJA, n = 155 aged 18-90,
   * abstract only: power fell across all bands with age under both propofol
   * and sevoflurane, and 70- to 90-year-olds showed oscillations "~2- to
   * 3-fold smaller in amplitude" than 18- to 38-year-olds. Taking 2.5-fold at
   * a midpoint of 80 yr gives log10(1/2.5) / (80 - 28) = -0.0076 per year in
   * amplitude. The 2.5-fold endpoint is measured; the linear-in-log form
   * between the two groups is an assumption.
   */
  ampLog10PerYear: { value: -0.0076, src: 'measured' },

  /**
   * Alpha falls faster than slow. Purdon 2015 reports this as a direction, not
   * a slope, so the extra decrement is an assumption: it is set to make alpha
   * about 1.6-fold lower again than the all-band factor by 80 yr, giving the
   * roughly 4-fold total alpha loss that the paper's young-vs-elderly spectra
   * are described as showing.
   */
  alphaExtraLog10PerYear: { value: -0.0039, src: 'assumption' },

  /**
   * Alpha peak frequency is lower in the elderly (Purdon 2015, direction only;
   * no slope was given, so the rate is an assumption: about 1 Hz lower by
   * 80 yr).
   */
  alphaFreqHzPerYear: { value: -0.019, src: 'assumption' },

  /**
   * Burst suppression gets likelier with age. Schwerin 2024 Anesth Analg,
   * n = 38,628, abstract only: the probability of any burst suppression rose
   * linearly with age by 1.9-9.8% per year of age, age was the single best
   * predictor (AUROC 0.646), and the volatile concentration that produced it
   * fell with age (sevoflurane rho = -0.71) while staying near 1.0
   * age-adjusted MAC. Modelled as the dose threshold for suppression falling
   * linearly with age (see SUPPRESSION below). The direction and the linearity
   * are measured; this coefficient is an assumption, because what the paper
   * reports is a change in the probability of an event, not a suppression
   * ratio against dose.
   */
  suppressionThresholdDropPerYear: { value: 0.0085, src: 'assumption' },

  /**
   * The same milligram per kilogram goes deeper in an old brain, so a given
   * dose is worth more effect-site exposure with age. This is the axis the
   * model was missing: age changed amplitude and the suppression threshold but
   * not potency, so a weight-based induction read the same depth at 30 and 90.
   *
   * The anchor is dosing practice rather than a measured Ce50 ratio: an
   * induction bolus is 2 to 2.5 mg/kg of propofol in a young adult and 1 to
   * 1.5 mg/kg over 70, which is a factor of about 1.7 for the same effect, and
   * Morisson 2026's 1.31 mg/kg in a cohort of median age 76 reached a lowest
   * BIS of 42 (38-48). The rate below is set so that both of those hold at
   * once: it is 1.44 at 75 yr and 1.73 at 90 yr against the 50-year-old
   * reference. Hence assumption. Elderly propofol pharmacokinetics (smaller
   * central volume, Schnider 1998; Schüttler and Ihmsen 2000, both from memory
   * of the standard account rather than read here) say the direction is real
   * and partly kinetic rather than purely pharmacodynamic, which this single
   * potency term does not separate.
   *
   * Applied only to the IV GABAergic hypnotics. An inhaled agent's dialled
   * percentage already becomes age-adjusted MAC in endTidalToMac, so applying
   * this to it as well would count the same correction twice.
   */
  hypnoticPotencyLog10PerYear: { value: 0.0057, src: 'assumption' },

  /**
   * Age-adjusted MAC. Nickalls and Mapleson 2003 BJA (abstract only) give
   * age-related iso-MAC charts for isoflurane, sevoflurane and desflurane
   * across 5-95 yr, built on Mapleson's 1996 meta-analysis; their worked
   * example is 1% isoflurane at 5 yr against 0.25% at 95 yr for the same total
   * MAC. The exponential form below, about -6.7% per decade from a 40-year-old
   * reference, is the one used clinically, but the coefficient itself was not
   * checked against the paper, only its direction and rough size, so it is
   * tagged as an assumption.
   */
  macAgeExponentPerYear: { value: -0.00269, src: 'assumption' },
  macAgeRefYears: 40
};

/**
 * Events. Each adds a decaying noxious-stimulus term; the EEG consequence of
 * that term is in pharmacodynamics.js.
 *
 * All of these are expert opinion or assumption. There is no trial that gives
 * band amplitudes before and after skin incision at a fixed anesthetic depth.
 * The one quantitative anchor is Ebensperger 2025 BJA (n = 14,770, abstract
 * only): episodes of RE-SE >= 10, the Entropy module's arousal marker, became
 * both more frequent and longer with increasing age. So arousal is real,
 * measurable and age-related; its size in µV is not sourced.
 *
 *   stimulus  peak strength, arbitrary units where 1 = a strong stimulus
 *   tauS      exponential decay time constant, seconds
 *   emg       extra facial EMG at the peak, 0 to 1
 */
export const EVENTS = {
  induction: { stimulus: 0.0, tauS: 1, emg: 0.0, src: 'assumption' },
  laryngoscopy: { stimulus: 1.0, tauS: 45, emg: 0.3, src: 'opinion' },
  intubation: { stimulus: 1.0, tauS: 60, emg: 0.3, src: 'opinion' },
  incision: { stimulus: 0.9, tauS: 120, emg: 0.2, src: 'opinion' },
  retraction: { stimulus: 0.7, tauS: 180, emg: 0.15, src: 'assumption' },
  closure: { stimulus: 0.2, tauS: 240, emg: 0.05, src: 'assumption' },
  extubation: { stimulus: 0.8, tauS: 60, emg: 0.5, src: 'opinion' },
  /** A marker only. Emergence is produced by the drugs being turned off. */
  emergence: { stimulus: 0.0, tauS: 1, emg: 0.0, src: 'assumption' }
};

/**
 * How a noxious stimulus changes the EEG, and how opioid blunts it. All
 * assumptions, shaped to the clinical teaching point that stimulation lightens
 * the trace: beta and gamma come up, the alpha-slow pattern gives way, EMG
 * appears.
 */
export const AROUSAL = {
  bandsPerUnit: {
    slow: { value: -2.0, src: 'assumption' },
    delta: { value: -2.0, src: 'assumption' },
    theta: { value: -1.0, src: 'assumption' },
    alpha: { value: -3.0, src: 'assumption' },
    beta: { value: 4.0, src: 'assumption' },
    gamma: { value: 4.0, src: 'assumption' }
  },
  /**
   * Stimulus is multiplied by exp(-k * opioidEffect). Lowered from 1.6 when the
   * opioid reference doses became clinical ones: an ordinary 2 µg/kg of
   * fentanyl now reaches ce = 1, where 1.6 would have blunted four fifths of a
   * laryngoscopy. At 0.9 it blunts about three fifths, which is nearer what an
   * induction dose does. Before this change no clinical opioid dose blunted
   * anything, because ce = 1 meant 30 µg/kg.
   */
  opioidBlunting: { value: 0.9, src: 'assumption' },
  /** Stimulus also lifts the suppression threshold: bursts return. */
  suppressionRelief: { value: 0.6, src: 'assumption' },
  emgGain: { value: 0.6, src: 'assumption' }
};

/**
 * Burst suppression. Purdon 2015 and Schwerin 2024 establish that it happens at
 * high doses of the GABAergic agents and more readily with age; neither gives a
 * dose-to-suppression-ratio curve, so the threshold and steepness below are
 * assumptions. They are set so that about 1.3 times the reference exposure
 * starts to suppress in a young adult, which is roughly 1.3 age-adjusted MAC or
 * a deep propofol infusion.
 *
 * Morisson 2026 Anesth Analg does measure the *toe* of the curve, which nothing
 * else here does: among 70+ patients who suppressed after a 1-1.5 mg/kg propofol
 * induction, the median time with SR > 0 was 48 s (0-104), mean SR 2.1%
 * (0.0-9.2) and max SR 2.6% (0.0-17.5). So first crossing is a few per cent of a
 * minute, not a near-flat trace. See `toe` below.
 */
export const SUPPRESSION = {
  /**
   * Exposure, in reference units, at which a 50-year-old of ordinary
   * sensitivity starts to suppress. With the age term this puts the threshold
   * near 1.0 age-adjusted MAC at 90 yr, which is where Schwerin 2024 found the
   * elderly suppressing, and above 1.5 in a young adult.
   */
  threshold: { value: 1.35, src: 'assumption' },
  steepness: { value: 0.9, src: 'assumption' },
  max: { value: 0.95, src: 'assumption' },
  /**
   * Softens the first part of the dose-response curve, so that just over the
   * threshold gives a few per cent suppressed rather than tens. The exposure
   * above threshold is passed through over^2 / (over + toe) before the tanh, so
   * the deep end is almost unchanged (62% against 68% at one reference unit
   * over) while the toe is four times gentler.
   *
   * Shape is an assumption; that the toe is shallow is measured, from
   * Morisson 2026's 2.1% mean SR at a just-suppressing induction dose.
   */
  toe: { value: 0.15, src: 'assumption' }
};

/**
 * Patient sensitivity to the GABAergic hypnotics: a multiplier on their
 * effect-site exposure, so a sensitive patient reacts to a standard dose as if
 * it were a larger one. Depth and burst suppression move together, which is
 * what was observed.
 *
 * Morisson 2026 Anesth Analg, n = 239 aged >= 70, post hoc analysis of the
 * POEGEA trial (NCT04825847), full text read. After a standardised propofol
 * induction of 1-1.5 mg/kg, 61/239 (25.5%) showed burst suppression on visually
 * adjudicated raw EEG. At an indistinguishable weight-based dose (1.31
 * [1.12-1.58] vs 1.28 [1.11-1.47] mg/kg, P = 0.414) they reached a lowest BIS of
 * 34 (26-41) against 42 (38-48), P < 0.001, and over the case spent 28 (5-71)
 * min with SR > 0 against 1 (0-4) min at comparable age-adjusted MAC.
 *
 * This is a separate axis from age because age did not differ between the
 * groups (75 [73-80] vs 76 [73-80], P = 0.585). Above 70, age no longer
 * discriminates; the variation is between patients.
 *
 * That the phenotype exists and roughly how deep it goes is measured. The
 * multiplier itself is an assumption, tuned by driving the real signal chain: a
 * 1.3 mg/kg propofol induction in a 75-year-old then reaches a measured index
 * of 34, exactly their suppressors' lowest BIS, with a mean suppression ratio
 * of 0.9% and a maximum of 5.9% against their mean of 2.1% (0.0-9.2) and
 * maximum of 2.6% (0.0-17.5), while an ordinary patient of the same age reads
 * 39 to 42 against their non-suppressors' 42 (38-48), and does not suppress at
 * all.
 *
 * It was 1.9 when the model had no age term on hypnotic potency, because the
 * multiplier was doing that job as well: an ordinary 75-year-old then read 63
 * on this induction instead of 42, so only a near-doubling could suppress
 * anyone. With PATIENT.hypnoticPotencyLog10PerYear carrying the age effect,
 * what is left for this axis is 15%, which is also a more plausible amount of
 * between-patient variation than 90%.
 *
 * What still does not match is the duration. The suppression lasts about 166 s
 * here against their median of 48 s (0-104), which is above the quartile
 * although inside the range their maxima imply. Redistribution shortened it
 * from five minutes, and the rest is the toe of the dose-response curve: the
 * exposure stays just over the threshold for as long as the bolus is near its
 * peak, and nothing in a one-compartment effect site makes that tip sharper.
 *
 * Nothing published gives a sensitivity distribution, so `vulnerable` is one
 * representative patient, not a quartile of the population. The multiplier is
 * applied only to the GABAergic hypnotics, because propofol is what was given;
 * whether such a patient is also sensitive to dexmedetomidine or ketamine is
 * untested here.
 */
export const SENSITIVITY = {
  normal: { value: 1.0, src: 'measured' },
  vulnerable: { value: 1.15, src: 'assumption' }
};

/**
 * Deep anesthesia costs alpha: past the reference exposure the alpha-slow
 * pattern gives way to slow waves alone before suppression proper. Direction
 * from the spectrograms in Steve's guide and from Hight 2020; the rate is an
 * assumption.
 */
export const DEEP_ALPHA_ROLLOFF = { value: -14.0, src: 'assumption' };
