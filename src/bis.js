// A derived BIS number, so residents can see that two monitors watching one
// brain do not read the same.
//
// This is NOT Aspect's BIS algorithm and the index it starts from is NOT
// Masimo's PSi: both are proprietary. What comes from the literature is the
// RELATION between the two indices, and only that.
//
// Soehle 2010 (Br J Anaesth 105:172-8, doi:10.1093/bja/aeq155, read in full)
// infused propofol in 17 patients to burst suppression and back, twice,
// recording PSI and BIS simultaneously, then fitted each index to one
// estimated effect-site concentration by NONMEM. Because both sigmoids share
// that concentration axis, eliminating the concentration maps one index onto
// the other. Those typical values are the only numbers here tagged measured.
//
// The paper's own equation, which is the one implemented below:
//   E = E0 + (Emax - E0) * Ce^gamma / (Ce50^gamma + Ce^gamma)
// with Ce from dCe/dt = (Cpl - Ce) * ke0 and plasma concentrations from the
// Schnider model.
//
// Three limits of that study, all from its methods, that this map inherits:
//   - the PSI came from a Hospira PSA 4000 running release 3.00.09, not a
//     Masimo SedLine. It is the predecessor algorithm on a predecessor device;
//   - every patient had oral midazolam 7.5 mg 45 min before induction, so it
//     is propofol on a benzodiazepine premed, not propofol alone;
//   - age was restricted to 18-65 and the mean was 36 (SD 12), so nothing here
//     is anchored above 65. This simulator's elderly cases are extrapolation.
//
// Cross-check, not used to drive anything: Shiraishi 2025 (BMC Anesthesiol
// 25:566, doi:10.1186/s12871-025-03464-6) recorded 994 simultaneous pairs in 60
// adults on remimazolam and fitted PSI = 0.936 x BIS - 7.26, mean BIS - PSI
// +10.9, limits of agreement -7.8 to 29.5. See CROSS_CHECK below.

/** Soehle 2010 NONMEM typical values. E in index points, Ce in µg/ml. */
export const PSI_CURVE = {
  e0: 89.3, eMax: 1.9, ce50: 1.38, gamma: 1.6, ke0: 0.103, src: 'measured',
};
export const BIS_CURVE = {
  e0: 92.3, eMax: 8.6, ce50: 1.92, gamma: 1.48, ke0: 0.131, src: 'measured',
};

export const CROSS_CHECK = {
  slope: 0.936, intercept: -7.26, bias: 10.9, loa: [-7.8, 29.5], src: 'measured',
};

// NOT APPLIED, and here so that the omission is on the record. The two fitted
// ke0 differ, so on a moving concentration BIS reaches a new level about this
// much sooner than PSI. Two measurements killed the idea of modelling it as a
// lead on the index's own slope:
//   - at steady surgical depth the simulated index has an SD of 1.6 points, and
//     a 124 s lead on a slope measured over 10 s turns that into an SD of 28
//     points. Widening the window to 120 s brings it down to 0.9, which is
//     quiet enough but then too slow to see a transition;
//   - this simulator's state changes are faster than the lead: emergence takes
//     the index from 37 to 70 in about 50 s, so a 124 s lead would have BIS at
//     the end state before the change began.
// Both are true of the model, not of patients: a real emergence is slower and a
// real PSI is smoother. Until the transitions are slowed, BIS here follows the
// index with no lead, and the guide says so.
export const LEAD_S = (1 / PSI_CURVE.ke0 - 1 / BIS_CURVE.ke0) * 60; // ~124 s

// BIS picks up frontalis EMG and PSI's artifact handling suppresses more of it.
// Shiraishi's mixed model put the extra gap at high EMG at a few points: awake
// 1.1 -> 5.6, emergence 10.2 -> 12.6, and intraoperative the other way. So the
// direction is measured and small; the size here, and tying it to this
// simulator's own EMG percentage, is an assumption.
//
// This is only the DIFFERENCE between the two devices, not the whole effect of
// muscle on a depth index. Whatever the simulated index itself does with EMG
// arrives here already in the index, and this adds BIS's extra sensitivity on
// top of it. Keep that in mind before tuning this number: if the index gains a
// muscle term of its own, this one does not need to grow with it.
export const EMG_GAIN = 4; // index points at EMG 100
export const EMG_FLOOR = 40; // below this, no lift; Shiraishi's "high EMG" mark

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** index -> pseudo effect-site concentration, by inverting a sigmoid Emax */
function ceOf(e, c) {
  const span = c.e0 - c.eMax;
  const f = clamp((c.e0 - e) / span, 1e-6, 1 - 1e-6);
  return c.ce50 * (f / (1 - f)) ** (1 / c.gamma);
}

/** pseudo effect-site concentration -> index */
function indexOf(ce, c) {
  const r = (ce / c.ce50) ** c.gamma;
  return c.e0 - (c.e0 - c.eMax) * (r / (1 + r));
}

/**
 * Map a simulated (PSi-like) index onto a BIS-like number.
 *
 * Inside the PSI curve's own range the map is the two sigmoids back to back.
 * Outside it the curves say nothing, so both ends are joined by a straight
 * line, which is this simulator's choice:
 *  - above PSI's E0 of 89.3 run to 100 at 100, close to the awake pair
 *    Shiraishi measured (PSI 90.8, BIS 93.5);
 *  - below PSI's Emax of 1.9 run to 0, because an isoelectric trace reads 0 on
 *    both monitors while Emax is only the asymptote of a drug-response curve.
 */
export function bisFromIndex(index) {
  if (!Number.isFinite(index)) return NaN;
  const i = clamp(index, 0, 100);
  if (i >= PSI_CURVE.e0) {
    const f = (i - PSI_CURVE.e0) / (100 - PSI_CURVE.e0);
    return BIS_CURVE.e0 + f * (100 - BIS_CURVE.e0);
  }
  if (i <= PSI_CURVE.eMax) return (i / PSI_CURVE.eMax) * BIS_CURVE.eMax;
  return indexOf(ceOf(i, PSI_CURVE), BIS_CURVE);
}

/** the straight-line cross-check, for tests and the teaching guide */
export function bisLinear(index) {
  return clamp((index - CROSS_CHECK.intercept) / CROSS_CHECK.slope, 0, 100);
}

/**
 * The derived BIS number, fed one simulated index per epoch in order. It holds
 * its last value while the index is held, which is what both monitors do
 * through an artifact.
 */
export class BisTrend {
  constructor() {
    this.value = NaN;
  }

  /**
   * @param index the simulated index for this epoch (NaN while it is held)
   * @param emg the EMG percentage for this epoch
   */
  push(index, emg) {
    if (!Number.isFinite(index)) return this.value;
    const lift = Number.isFinite(emg)
      ? EMG_GAIN * clamp((emg - EMG_FLOOR) / (100 - EMG_FLOOR), 0, 1)
      : 0;
    this.value = clamp(bisFromIndex(index) + lift, 0, 100);
    return this.value;
  }
}
