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
 *   tHalfElim   effect-site decay half-life, minutes: how fast ce falls after
 *               a bolus. Lumps redistribution and elimination into one
 *               exponential, which is wrong in detail but right in direction.
 *   tHalfKe0    plasma-to-effect-site equilibration half-life, minutes: the lag
 *               between giving the drug and seeing the EEG change.
 *   tHalfWash   inhaled only: end-tidal wash-in / wash-out half-life, minutes.
 *
 * bands         dB of power change at ce = 1, relative to awake
 * alphaFreq     where this drug puts the alpha/spindle peak, Hz
 * suppressant   does this drug produce burst suppression at all
 * gabaergic     does ketamine's measured antagonism of the alpha/slow/theta
 *               pattern apply to it
 */
export const DRUGS = {
  propofol: {
    label: 'Propofol',
    kinetics: {
      kind: 'iv',
      refBolus: 2.0, // mg/kg
      refRate: 100, // µg/kg/min
      loadOverMin: { value: 10, src: 'assumption' },
      tHalfElim: { value: 12, src: 'assumption' },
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
      // than propofol (Akeju 2014). The absolute figures are assumptions.
      beta: { value: -4.0, src: 'assumption' },
      gamma: { value: -11.0, src: 'assumption' }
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
      beta: { value: -4.0, src: 'assumption' },
      gamma: { value: -11.0, src: 'assumption' }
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
      beta: { value: -4.0, src: 'assumption' },
      gamma: { value: -11.0, src: 'assumption' }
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
    suppressionRelief: { value: 0.5, src: 'assumption' }
  },

  dexmedetomidine: {
    label: 'Dexmedetomidine',
    kinetics: {
      kind: 'iv',
      refBolus: 1.0, // µg/kg over 10 min, the loading dose Akeju 2014 used
      refRate: 0.7, // µg/kg/h, the maintenance rate Akeju 2014 used
      loadOverMin: { value: 15, src: 'assumption' },
      tHalfElim: { value: 100, src: 'assumption' },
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
      refBolus: 30, // µg/kg: the high-dose cardiac range Sebel 1981 studied
      refRate: 0.5, // µg/kg/min
      loadOverMin: { value: 10, src: 'assumption' },
      tHalfElim: { value: 30, src: 'assumption' },
      tHalfKe0: { value: 5, src: 'assumption' }
    },
    // Sebel 1981 Anesthesiology, n = 39, abstract only: fentanyl 30-70 µg/kg
    // during cardiac surgery gives "high-voltage slow delta waves", with no
    // awareness and no report of burst suppression. Nitrous oxide did not
    // change the EEG response to fentanyl.
    // Note that ce = 1 here means 30 µg/kg, far above a normal 1-3 µg/kg
    // intraoperative dose, so an ordinary opioid dose moves these bands very
    // little. That is the intended behaviour.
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
      tHalfElim: { value: 4, src: 'assumption' },
      tHalfKe0: { value: 1.2, src: 'assumption' }
    },
    // Olofsen 2002 Anesthesiology, n = 36: remifentanil at 8 ng/ml raised the
    // sevoflurane C50 for spectral edge by 80% and cut E_MIN by 80%, but did
    // not change the sevoflurane C50 derived from BIS. So the main modelled
    // action is antinociception, not a band signature of its own.
    bands: {
      slow: { value: 3.0, src: 'assumption' },
      delta: { value: 3.0, src: 'assumption' },
      theta: { value: 1.0, src: 'assumption' },
      alpha: { value: -1.0, src: 'assumption' },
      beta: { value: -3.0, src: 'assumption' },
      gamma: { value: -3.0, src: 'assumption' }
    },
    alphaFreq: { value: 9.5, src: 'assumption' },
    spindle: { value: 0.0, src: 'assumption' },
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
  }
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
  /** Stimulus is multiplied by exp(-k * opioidEffect). */
  opioidBlunting: { value: 1.6, src: 'assumption' },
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
 * Two things make this a separate axis from age rather than more of it:
 *  - Age did not differ between the groups (75 [73-80] vs 76 [73-80],
 *    P = 0.585). Above 70, age no longer discriminates; the variation is
 *    between patients.
 *  - Our age term alone cannot reach the observed behaviour at all. Propofol's
 *    refBolus is 2.0 mg/kg and the bolus kernel peaks at exactly ce = 1, so
 *    1.3 mg/kg peaks at ce 0.65, while the threshold is 1.14 at age 75 and 1.01
 *    at 90. Without this multiplier a standard induction cannot suppress at any
 *    age, where the paper sees it in one patient in four.
 *
 * That the phenotype exists and roughly how deep it goes is measured. The
 * multiplier itself is an assumption, tuned by driving the real signal chain: a
 * 1.3 mg/kg propofol induction in a 75-year-old then reaches a measured index of
 * 35 against the paper's lowest BIS of 34, and suppresses for a while at a mean
 * ratio of 2.5% against their mean SR of 2.1% and max of 2.6%, while an ordinary
 * patient of the same age does not suppress at all. What does not match is the
 * duration: ours runs about 3 min against their median 48 s, because one
 * effect compartment with a 12 min half-life has no redistribution to end it.
 *
 * Nothing published gives a sensitivity distribution, so `vulnerable` is one
 * representative patient, not a quartile of the population. The multiplier is
 * applied only to the GABAergic hypnotics, because propofol is what was given;
 * whether such a patient is also sensitive to dexmedetomidine or ketamine is
 * untested here.
 */
export const SENSITIVITY = {
  normal: { value: 1.0, src: 'measured' },
  vulnerable: { value: 1.9, src: 'assumption' }
};

/**
 * Deep anesthesia costs alpha: past the reference exposure the alpha-slow
 * pattern gives way to slow waves alone before suppression proper. Direction
 * from the spectrograms in Steve's guide and from Hight 2020; the rate is an
 * assumption.
 */
export const DEEP_ALPHA_ROLLOFF = { value: -14.0, src: 'assumption' };
