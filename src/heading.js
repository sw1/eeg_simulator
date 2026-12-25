// where each slider will come to rest, so the page can show it before it does.
import { BANDS, resolveParams } from './params.js';

// a preset knows its own end point. a drug case has none: a bolus peaks and
// washes out, so the useful answer is the next turning point, i.e. the peak on
// the way up and the washed-out value after it. looks up to 3 h ahead, finely
// at first because boluses and events turn within minutes.
const AHEAD = [];
for (let s = 5; s <= 600; s += 5) AHEAD.push(s);
for (let s = 660; s <= 10800; s += 60) AHEAD.push(s);

const TURN = 0.02; // share of the slider's range that counts as a real reversal

/** every slider as [name, range, reader] */
const FIELDS = [
  ...BANDS.flatMap(({ key, lo, hi, max }) => [
    [`amp-${key}`, max, (p) => p.bands[key].amp],
    [`freq-${key}`, hi - lo, (p) => p.bands[key].freq],
  ]),
  ['supp', 0.95, (p) => p.suppression],
];

function nextTurn(values, tol) {
  const from = values[0];
  let dir = 0;
  let far = from;
  for (const v of values) {
    if (dir === 0) {
      if (Math.abs(v - from) <= tol) continue;
      dir = Math.sign(v - from);
      far = v;
    } else if ((v - far) * dir > 0) far = v;
    else if ((far - v) * dir > tol) break;
  }
  return far;
}

/** slider name -> value it is heading for, from the source alone */
export function headings(source, t) {
  const path = source.settled
    ? [source.settled()]
    : [0, ...AHEAD].map((s) => resolveParams(source.at(t + s)));
  return Object.fromEntries(FIELDS.map(([name, range, read]) => [
    name, nextTurn(path.map(read), TURN * range),
  ]));
}
