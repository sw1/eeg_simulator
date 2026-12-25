// sections of the two text tabs. a section is { title, html }, or { id, title,
// blocks } for the Teaching guide, whose text is written as data rather than as
// html so that tests can check it, or just a heading while its text is still to
// come.
import { INSTRUCTIONS } from './instructions.js';
import { GUIDE } from './guide-content.js';
import { renderBlocks } from './guide-render.js';

const FILLER = 'Placeholder. Text for this section is still to come.';

export const PAGES = {
  instructions: INSTRUCTIONS,
  guide: GUIDE,
};

export function fillPage(root, sections) {
  for (const item of sections) {
    const { title, html, blocks, id } = typeof item === 'string'
      ? { title: item, html: `<p>${FILLER}</p>` }
      : item;
    const section = document.createElement('section');
    const h = document.createElement('h2');
    h.textContent = title;
    if (blocks) renderBlocks(section, blocks);
    else section.innerHTML = html; // our own fixed text, never user input
    if (id) section.id = id;
    section.prepend(h);
    root.append(section);
  }
}
