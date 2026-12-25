import test from 'node:test';
import assert from 'node:assert/strict';
import { createShowExample } from '../src/examples.js';

test('a named example opens the simulator, then runs with the controls', () => {
  const calls = [];
  const controls = {};
  const show = createShowExample(
    () => calls.push('open'),
    controls,
    { demo: (c) => calls.push(c) },
  );
  assert.equal(show('demo'), true);
  assert.equal(calls[0], 'open');
  assert.equal(calls[1], controls);
  assert.equal(calls.length, 2);
});

test('an unknown example leaves the current tab alone', (t) => {
  t.mock.method(console, 'warn', () => {});
  let opened = false;
  const show = createShowExample(() => { opened = true; }, {}, {});
  assert.equal(show('missing'), false);
  assert.equal(show('toString'), false);
  assert.equal(opened, false);
});
