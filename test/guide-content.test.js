import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE, GUIDE_IDS } from '../src/ui/guide-content.js';
import { EXAMPLES } from '../src/examples.js';
import { BLOCK_KINDS } from '../src/ui/guide-render.js';
import { BANDS } from '../src/params.js';
import { DRUGS } from '../src/pharmacodynamics.js';
import { PATIENT } from '../src/drug-parameters.js';

const blocks = GUIDE.flatMap((s) => s.blocks);
const text = JSON.stringify(GUIDE);
const KINDS = BLOCK_KINDS;

test('every section has an id, a title and at least one block', () => {
  for (const s of GUIDE) {
    assert.ok(s.id && /^[a-z-]+$/.test(s.id), `bad id: ${s.id}`);
    assert.ok(s.title?.length > 3, `bad title in ${s.id}`);
    assert.ok(s.blocks.length > 0, `no blocks in ${s.id}`);
  }
  assert.equal(new Set(GUIDE_IDS).size, GUIDE.length);
});

test('every block is of a kind the renderer knows', () => {
  for (const b of blocks) {
    const kind = KINDS.find((k) => k in b);
    assert.ok(kind, `unknown block: ${Object.keys(b).join(', ')}`);
    if (kind === 'question') assert.ok(b.answer?.length > 20, `thin answer: ${b.question}`);
    if (kind === 'table') {
      for (const row of b.table.rows) assert.equal(row.length, b.table.head.length);
    }
  }
});

test('every "Show me" button names an example that exists', () => {
  const named = blocks.filter((b) => 'example' in b).map((b) => b.example);
  assert.ok(named.length >= 5, 'the guide should offer several examples');
  for (const name of named) {
    assert.ok(Object.hasOwn(EXAMPLES, name), `no example named ${name}`);
  }
});

test('every example is reachable from the guide', () => {
  const named = new Set(blocks.filter((b) => 'example' in b).map((b) => b.example));
  for (const name of Object.keys(EXAMPLES)) {
    assert.ok(named.has(name), `${name} has no button`);
  }
});

test('links are https or in-page only, so nothing renders as a bare scheme', () => {
  for (const [, href] of text.matchAll(/\]\(([^)]+)\)/g)) {
    assert.match(href, /^(https:\/\/|#)/, `bad link target: ${href}`);
  }
});

// The guide quotes numbers that live in the code. These are the ones a reader
// would be misled by if the code moved and the text did not.
test('the band table matches src/params.js', () => {
  const row = GUIDE.find((s) => s.id === 'bands').blocks
    .find((b) => b.table)?.table.rows;
  assert.equal(row.length, BANDS.length);
  for (const [i, { label, lo, hi }] of BANDS.entries()) {
    assert.equal(row[i][0], label);
    assert.equal(row[i][1], `${lo} to ${hi} Hz`);
  }
});

test('the quoted alpha peak frequencies match the drug parameters', () => {
  assert.match(text, new RegExp(`${DRUGS.propofol.alphaFreq.value} Hz`));
  assert.match(text, new RegExp(`${DRUGS.sevoflurane.alphaFreq.value} Hz`));
  assert.match(text, new RegExp(`${DRUGS.dexmedetomidine.alphaFreq.value} Hz`));
});

test('the quoted ketamine band figures match the measured table', () => {
  const dB = (key) => DRUGS.ketamine.bands[key].value.toFixed(1);
  assert.match(text, new RegExp(`\\+${dB('slow')} dB`));
  assert.match(text, new RegExp(`${dB('beta')} dB`.replace('-', '−')));
  assert.match(text, new RegExp(`\\+${dB('gamma')} dB`));
});

test('the quoted age slope matches the amplitude term', () => {
  assert.equal(PATIENT.alphaFreqHzPerYear.value, -0.019);
  assert.match(text, /0\.019 Hz per year/);
});

test('the provenance counts match src/drug-parameters.js', async () => {
  const { readFile } = await import('node:fs/promises');
  const file = await readFile(new URL('../src/drug-parameters.js', import.meta.url), 'utf8');
  const tally = { measured: 0, opinion: 0, assumption: 0 };
  for (const [, tag] of file.matchAll(/src:\s*'(\w+)'/g)) tally[tag] += 1;
  assert.match(text, new RegExp(`${tally.measured} measured, ${tally.opinion} opinion`));
  assert.match(text, new RegExp(`${tally.assumption} assumption`));
});

test('the honesty points the guide must keep making are still in it', () => {
  for (const needle of [
    'not PSi', // the index is this project's, not Masimo's
    '166', // suppression duration against Morisson's 48 s median
    '48 s', //
    'assumption', // the share of the model that is assumed
    'abstract', // which papers were read in full
  ]) {
    assert.ok(text.includes(needle), `the guide no longer says "${needle}"`);
  }
});
