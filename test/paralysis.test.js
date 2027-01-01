/**
 * Neuromuscular block, which is the one drug class here that is meant to
 * change the monitor without changing the brain.
 *
 * The assertions split into two kinds on purpose. Those on the params check
 * that nothing cortical moved: every band amplitude and frequency must be
 * untouched by a paralysing dose. Those on sim.epochs check that the measured
 * numbers moved anyway, which is the published failure this models
 * (Schuller 2015, BIS reaching 44 and 47 in awake volunteers; see docs/decisions.md D-25).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/simulation.js';
import { createPharmacodynamics } from '../src/pharmacodynamics.js';
import { BAND_KEYS } from '../src/params.js';
import { NO_MUSCLE_CEILING } from '../src/metrics.js';

const AWAKE_ADULT = { ageYears: 34, weightKg: 80 };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Run a case and read the measured epochs over a window ending at `seconds`. */
function run({ doses, seconds, read = 25, seed = 7, patient = AWAKE_ADULT }) {
  const source = createPharmacodynamics({ patient, doses });
  const sim = new Simulation({ source, seed });
  sim.advance(seconds);
  const late = sim.epochs.slice(-read);
  const avg = (field) => mean(late.map((e) => e[field]).filter(Number.isFinite));
  return { source, sim, avg };
}

const rocuronium = [{ kind: 'bolus', drug: 'rocuronium', dose: 0.6, t: 60 }];

test('a paralysing dose changes no band, no background and no spindling', () => {
  const plain = createPharmacodynamics({ patient: AWAKE_ADULT, doses: [] });
  const blocked = createPharmacodynamics({ patient: AWAKE_ADULT, doses: rocuronium });
  const before = plain.at(400);
  const after = blocked.at(400);
  for (const key of BAND_KEYS) {
    assert.equal(after.bands[key].amp, before.bands[key].amp, `${key} amplitude moved`);
    assert.equal(after.bands[key].freq, before.bands[key].freq, `${key} frequency moved`);
  }
  for (const key of ['background', 'spindle', 'suppression', 'coupling']) {
    assert.equal(after[key], before[key], `${key} moved`);
  }
  // and the two things it is allowed to change did change
  assert.ok(after.detail.block > 0.9, `block ${after.detail.block}`);
  assert.ok(after.emg < 0.05, `emg ${after.emg}`);
  assert.ok(after.blink < 0.05, `blink ${after.blink}`);
});

test('an awake volunteer given rocuronium reads as anaesthetised', () => {
  const awake = run({ doses: [], seconds: 300 });
  const blocked = run({ doses: rocuronium, seconds: 300 });
  assert.ok(awake.avg('index') > 85, `awake index ${awake.avg('index')}`);
  assert.ok(awake.avg('emg') > 25, `awake EMG ${awake.avg('emg')}`);
  // Schuller 2015 measured lowest values of 44 and 47 on BIS in this experiment
  assert.ok(blocked.avg('emg') < 2, `blocked EMG ${blocked.avg('emg')}`);
  assert.ok(
    blocked.avg('index') < 60 && blocked.avg('index') >= NO_MUSCLE_CEILING - 2,
    `blocked index ${blocked.avg('index')}`,
  );
});

test('the fall is not in the eeg: fast power is the same paralysed', () => {
  const awake = run({ doses: [], seconds: 300 });
  const blocked = run({ doses: rocuronium, seconds: 300 });
  const fast = ({ sim }) => {
    const late = sim.epochs.slice(-25).filter((e) => !e.artifact);
    const df = late[0].df;
    return mean(
      late.map((e) => {
        let p = 0;
        for (let k = Math.ceil(20 / df); k <= Math.floor(40 / df); k += 1) p += e.left[k] * df;
        return p;
      }),
    );
  };
  const ratio = fast(blocked) / fast(awake);
  // the muscle this signal loses lives mostly above 45 Hz, so 20-40 Hz barely
  // moves: the index falls because of its muscle term, not because the cortex
  // got quieter
  assert.ok(ratio > 0.7 && ratio < 1.4, `fast power ratio ${ratio}`);
});

test('reversal brings the number back, and only for the right drugs', () => {
  const reversed = run({
    doses: [
      ...rocuronium,
      { kind: 'bolus', drug: 'sugammadex', dose: 4, t: 420 },
    ],
    seconds: 660,
  });
  assert.ok(reversed.avg('index') > 85, `after sugammadex ${reversed.avg('index')}`);
  assert.ok(reversed.avg('emg') > 25, `EMG after sugammadex ${reversed.avg('emg')}`);

  // suxamethonium is not an aminosteroid, so sugammadex does nothing to it
  const notReversed = createPharmacodynamics({
    patient: AWAKE_ADULT,
    doses: [
      { kind: 'bolus', drug: 'suxamethonium', dose: 1.5, t: 60 },
      { kind: 'bolus', drug: 'sugammadex', dose: 4, t: 90 },
    ],
  });
  assert.ok(notReversed.at(120).detail.block > 0.8, 'suxamethonium block was reversed');
});

test('an anaesthetised patient reads the same paralysed or not', () => {
  const doses = [{ kind: 'inhaled', drug: 'sevoflurane', percent: 2.2, t: 0 }];
  const plain = run({ doses, seconds: 900, patient: { ageYears: 50 } });
  const blocked = run({
    doses: [...doses, { kind: 'bolus', drug: 'rocuronium', dose: 0.6, t: 60 }],
    seconds: 900,
    patient: { ageYears: 50 },
  });
  // the muscle term must not bite at depth: a volatile has already taken the
  // muscle away, so adding a blocking drug can only remove the blinks.
  // Measured in patients by Dahaba 2004 (full text): 30 patients held at a BIS
  // near 40 and given mivacurium read 44-45 on BIS 3.4 and 40-41 on BIS-XP
  // from a train-of-four of zero through full recovery, with no significant
  // change. Vereecke 2006 agrees for the A-Line and both entropies. The
  // 5-point tolerance is still our number, not theirs.
  assert.ok(
    Math.abs(plain.avg('index') - blocked.avg('index')) < 5,
    `${plain.avg('index')} vs ${blocked.avg('index')}`,
  );
});

test('ketamine keeps its muscle, so the index still reads high', () => {
  const ketamine = run({
    doses: [
      { kind: 'bolus', drug: 'ketamine', dose: 1.5, t: 60 },
      { kind: 'infusion', drug: 'ketamine', rate: 25, t: 60 },
    ],
    seconds: 660,
    patient: { ageYears: 50 },
  });
  // the floor is set low enough that the fast-activity marker still fires
  // under ketamine, so the muscle it keeps is modest: about 14% here, which
  // lifts the ceiling to the high seventies rather than clearing it entirely
  assert.ok(ketamine.avg('index') > 70, `ketamine index ${ketamine.avg('index')}`);
  assert.ok(ketamine.avg('emg') > 8, `ketamine EMG ${ketamine.avg('emg')}`);

  // KNOWN FAILURE, asserted so that a change to it is deliberate. Paralyse the
  // same patient and the number falls like anyone else's. Vereecke 2006 (full
  // text) shows ketamine's effect on the entropy monitor survives rocuronium,
  // and cannot separate the mechanisms on BIS. Separating the two here needs a
  // feature this index does not have; see docs/decisions.md D-25.
  const blocked = run({
    doses: [
      { kind: 'bolus', drug: 'ketamine', dose: 1.5, t: 60 },
      { kind: 'infusion', drug: 'ketamine', rate: 25, t: 60 },
      { kind: 'bolus', drug: 'rocuronium', dose: 0.6, t: 300 },
    ],
    seconds: 660,
    patient: { ageYears: 50 },
  });
  assert.ok(blocked.avg('index') < 60, `paralysed ketamine index ${blocked.avg('index')}`);
});
