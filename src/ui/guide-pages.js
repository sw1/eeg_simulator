// sections of the two text tabs. a section is { title, html }, or just a heading
// while its text is still to come.
import { INSTRUCTIONS } from './instructions.js';

const FILLER = 'Placeholder. Text for this section is still to come.';

export const PAGES = {
  instructions: INSTRUCTIONS,
  guide: [
    'Reading the spectrogram',
    'States of anesthesia',
    'Drug signatures',
    'Age and the EEG',
    'Surgical events and artifact',
    'Limits of the index',
    'References',
  ],
};

export function fillPage(root, sections) {
  for (const item of sections) {
    const { title, html } = typeof item === 'string'
      ? { title: item, html: `<p>${FILLER}</p>` }
      : item;
    const section = document.createElement('section');
    const h = document.createElement('h2');
    h.textContent = title;
    section.innerHTML = html; // our own fixed text, never user input
    section.prepend(h);
    root.append(section);
  }
}
