// section headings for the two text tabs. placeholder only, no teaching text yet.
const FILLER = 'Placeholder. Text for this section is still to come.';

export const PAGES = {
  instructions: [
    'Reading the monitor screen',
    'Choosing a preset state',
    'Running a case with drugs, age and events',
    'Splitting the trace into waves',
    'Comparing power spectra',
    'Time, speed and display settings',
  ],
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

export function fillPage(root, headings) {
  for (const text of headings) {
    const section = document.createElement('section');
    const h = document.createElement('h2');
    const p = document.createElement('p');
    h.textContent = text;
    p.textContent = FILLER;
    section.append(h, p);
    root.append(section);
  }
}
