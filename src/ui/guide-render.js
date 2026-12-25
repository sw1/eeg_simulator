// renders the Teaching guide's sections, which are written as data in
// guide-content.js rather than as html. Everything here builds nodes and sets
// textContent, so the text can hold a stray < or & without being escaped by
// hand, and so the content can be checked by tests without a DOM.
//
// The Instructions tab stays on the { title, html } form in guide-pages.js.

const el = (tag, text) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
};

// **bold**, *italic*, `code` and [label](https://…) or [label](#anchor)
const INLINE = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g;

/** one link, or plain text when the target is not a plain https or in-page one */
function link(label, href) {
  if (!/^(https:\/\/|#)/.test(href)) return label;
  const a = el('a', label);
  a.href = href;
  if (href.startsWith('https://')) {
    a.target = '_blank';
    a.rel = 'noreferrer';
  }
  return a;
}

/** text with the small inline vocabulary turned into nodes */
export function inline(text) {
  const out = [];
  let i = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > i) out.push(text.slice(i, m.index));
    const [full, bold, em, code, label, href] = m;
    if (bold !== undefined) out.push(el('strong', bold));
    else if (em !== undefined) out.push(el('em', em));
    else if (code !== undefined) out.push(el('code', code));
    else out.push(link(label, href));
    i = m.index + full.length;
  }
  if (i < text.length) out.push(text.slice(i));
  return out;
}

const para = (text, className) => {
  const p = el('p');
  p.append(...inline(text));
  if (className) p.className = className;
  return p;
};

function listOf(items, tag) {
  const list = el(tag);
  for (const item of items) {
    const li = el('li');
    li.append(...inline(item));
    list.append(li);
  }
  return list;
}

/** same shape as the Instructions tab's tables, scroll wrapper included */
function tableOf({ head, rows }) {
  const table = el('table');
  const headRow = el('tr');
  for (const cell of head) {
    const th = el('th', cell);
    th.scope = 'col';
    headRow.append(th);
  }
  const thead = el('thead');
  thead.append(headRow);
  table.append(thead);
  const body = el('tbody');
  for (const row of rows) {
    const tr = el('tr');
    row.forEach((cell, i) => {
      const box = el(i === 0 ? 'th' : 'td');
      if (i === 0) box.scope = 'row';
      box.append(...inline(String(cell)));
      tr.append(box);
    });
    body.append(tr);
  }
  table.append(body);
  const wrap = el('div');
  wrap.className = 'scroll';
  wrap.append(table);
  return wrap;
}

/** a "Show me" button; main.js listens for data-example anywhere on the page */
function exampleButton({ example, label }) {
  const b = el('button', label ?? 'Show me');
  b.type = 'button';
  b.className = 'show-me';
  b.dataset.example = example;
  return b;
}

/** a question whose answer stays hidden until it is opened */
function questionOf({ question, answer }) {
  const details = el('details');
  const summary = el('summary');
  summary.append(...inline(question));
  details.append(summary, para(answer));
  return details;
}

const BLOCKS = {
  p: (b) => para(b.p),
  sub: (b) => el('h3', b.sub),
  note: (b) => para(b.note, 'note'),
  list: (b) => listOf(b.list, 'ul'),
  ordered: (b) => listOf(b.ordered, 'ol'),
  table: (b) => tableOf(b.table),
  example: (b) => exampleButton(b),
  question: (b) => questionOf(b),
};

/** the block kinds a section may use, for tests and for a clear failure */
export const BLOCK_KINDS = Object.keys(BLOCKS);

/** fill one section element from a list of blocks */
export function renderBlocks(section, blocks) {
  for (const block of blocks) {
    const kind = BLOCK_KINDS.find((k) => k in block);
    if (!kind) throw new Error(`unknown block: ${Object.keys(block).join(', ')}`);
    section.append(BLOCKS[kind](block));
  }
  return section;
}
