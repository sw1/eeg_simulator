import test from 'node:test';
import assert from 'node:assert/strict';
import { headings } from '../src/heading.js';
import { StateSource, STATES } from '../src/states.js';
import { createPharmacodynamics } from '../src/pharmacodynamics.js';

test('a preset heads for its end point from the moment it is chosen', () => {
  for (const { key, steps } of STATES) {
    const source = new StateSource('awake');
    source.select(key, 100);
    const end = steps.at(-1)[1];
    for (const t of [100, 130, 1000]) {
      const to = headings(source, t);
      assert.equal(to['amp-alpha'], end.bands.alpha.amp, key);
      assert.equal(to['freq-beta'], end.bands.beta.freq, key);
      assert.equal(to.supp, end.suppression, key);
    }
  }
});

test('a bolus heads for its peak, then for the washed-out value', () => {
  const source = createPharmacodynamics({
    doses: [{ drug: 'propofol', kind: 'bolus', t: 0, dose: 2 }],
  });
  const slow = (t) => source.at(t).bands.slow.amp;
  let peakT = 0;
  for (let t = 0; t < 1800; t++) if (slow(t) > slow(peakT)) peakT = t;
  const up = headings(source, 0)['amp-slow'];
  assert.ok(Math.abs(up - slow(peakT)) < 0.5, `${up} vs peak ${slow(peakT)}`);
  const down = headings(source, peakT + 120)['amp-slow'];
  assert.ok(down < slow(0) + 1, `${down} vs baseline ${slow(0)}`);
});

test('an infusion heads for its first turn, and an idle case goes nowhere', () => {
  const source = createPharmacodynamics({
    doses: [{ drug: 'propofol', kind: 'infusion', t: 0, rate: 100 }],
  });
  // the virtual loading dose overshoots before it settles, so the first thing
  // the slider is heading for is that peak, not the plateau behind it
  const slow = (t) => source.at(t).bands.slow.amp;
  let peakT = 0;
  for (let t = 0; t < 10800; t += 5) if (slow(t) > slow(peakT)) peakT = t;
  assert.ok(Math.abs(headings(source, 0)['amp-slow'] - slow(peakT)) < 0.5);
  const plateau = slow(10800);
  assert.ok(Math.abs(headings(source, peakT + 600)['amp-slow'] - plateau) < 1);
  const idle = createPharmacodynamics();
  assert.equal(headings(idle, 50)['amp-slow'], idle.at(50).bands.slow.amp);
});
