import test from 'node:test';
import assert from 'node:assert/strict';
import { psd, bandPower, spectralEdge } from '../src/spectrum.js';

const FS = 250;
const sine = (f, amp, n = 1000) =>
  Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / FS));

test('psd recovers the frequency and power of a sine', () => {
  const s = psd(sine(10, 20), FS);
  const total = bandPower(s, 0, 125);
  assert.ok(Math.abs(total - 200) < 6, `power ${total}`); // amp^2 / 2
  assert.ok(bandPower(s, 9, 11) / total > 0.97);
});

test('spectral edge sits just below the last component that matters', () => {
  const x = sine(3, 20).map((v, i) => v + 10 * Math.sin((2 * Math.PI * 12 * i) / FS));
  const sef = spectralEdge(psd(x, FS));
  assert.ok(sef > 11.5 && sef < 12.8, `sef ${sef}`);
});

test('spectral edge of silence is not a number', () => {
  assert.ok(Number.isNaN(spectralEdge(psd(new Float32Array(1000), FS))));
});
