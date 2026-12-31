// named examples for the "Show me" buttons in the guide tabs.
//
// an example is a function of the app controls that main.js passes in:
//   EXAMPLES['deep-propofol'] = ({ sim, waves, casePanel, chooseState, setMode }) => { ... }
// and any button with data-example="deep-propofol" runs it.
//
// each one leaves the simulator in a state that already shows the pattern, so
// it advances the clock far enough for the spectrogram to have filled and for
// any wash-in to have happened. none of them reads the model: they order the
// same things a resident would order from the panel.

const SETTLE_S = 150; // long enough to fill the index's and SR's own windows

/** the age slider is the panel's own control, so drive it, not the field */
function setAge(casePanel, years) {
  const input = globalThis.document?.getElementById('age');
  if (input) {
    input.value = String(years);
    input.dispatchEvent(new Event('input'));
    return;
  }
  casePanel.ageYears = years;
  casePanel.rebuild();
}

function setSensitive(casePanel, on) {
  const box = globalThis.document?.getElementById('sensitive');
  if (box && box.checked !== on) {
    box.checked = on;
    box.dispatchEvent(new Event('change'));
  }
}

/**
 * dial a vaporiser through the panel's own select, so the dial shows what is
 * running. setInhaled alone changes the model but leaves the select on "off",
 * which reads as a bug to anyone who presses a Show me button and then looks
 * at the panel.
 */
function setGas(casePanel, drug, percent) {
  const dial = globalThis.document?.querySelector(
    `[aria-label="${drug === 'sevoflurane' ? 'Sevoflurane' : drug} end-tidal percentage"]`,
  );
  if (dial) {
    dial.value = String(percent);
    dial.dispatchEvent(new Event('change'));
    return;
  }
  casePanel.setInhaled(drug, percent);
}

/**
 * start an infusion through the panel, so the pump shows as running and the
 * plateau load is given. The panel's Infuse button is found by its own label;
 * without a DOM the pressed state is simply not drawn anywhere.
 */
function infuse(casePanel, drug, label, rate, unit) {
  if (casePanel.running.has(drug)) return;
  const button = globalThis.document?.querySelector(`[aria-label="${label} infusion on or off"]`)
    ?? { setAttribute() {} };
  casePanel.toggleInfusion(drug, rate, unit, button);
}

/** an empty case at a chosen age: the starting point for every drug example */
function freshCase({ casePanel, setMode }, ageYears, sensitive = false) {
  setMode(true);
  casePanel.reset();
  setSensitive(casePanel, sensitive);
  setAge(casePanel, ageYears);
}

export const EXAMPLES = {
  // a plain surgical-depth screen: alpha on slow delta, nothing else going on
  'surgical-alpha': ({ sim, chooseState }) => {
    chooseState('surgical');
    sim.advance(SETTLE_S);
  },

  // slow and delta all the way up: the spectrogram reddens at the bottom, the
  // index falls, and the suppression ratio stays at zero
  'more-delta': ({ sim, waves, chooseState }) => {
    chooseState('surgical');
    sim.advance(SETTLE_S);
    sim.overrides.slow = { amp: 34 };
    sim.overrides.delta = { amp: 28 };
    waves.sync();
    sim.advance(90);
  },

  // the same depth of index reached the other way: the gate, with ordinary
  // wave amplitudes, which is what puts black columns on the spectrogram
  'suppression-gate': ({ sim, waves, chooseState }) => {
    chooseState('surgical');
    sim.advance(60);
    sim.scalars.suppression = 0.5;
    waves.sync();
    sim.advance(SETTLE_S);
  },

  emergence: ({ sim, chooseState }) => {
    chooseState('surgical');
    sim.advance(120);
    chooseState('emergence');
    sim.advance(120); // part way through, so the drift is still happening
  },

  // ketamine as the anaesthetic: unconscious by the model's own sedation
  // score, index in the middle seventies. Measured at 74-77 against 50 for a
  // propofol infusion, which is the trap this is here to show. It read 86
  // before the index gained its muscle term.
  'ketamine-reads-high': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 50);
    casePanel.giveBolus('ketamine', 1.5, 'mg/kg');
    infuse(casePanel, 'ketamine', 'Ketamine', 25, 'µg/kg/min');
    sim.advance(660);
  },

  // the same patient on a hypnotic instead, for the comparison that matters:
  // deeply anaesthetised on both, index about 25 points apart
  'propofol-for-comparison': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 50);
    casePanel.giveBolus('propofol', 1.65, 'mg/kg');
    infuse(casePanel, 'propofol', 'Propofol', 100, 'µg/kg/min');
    sim.advance(660);
  },

  // a load and an infusion, nothing else, so the spindles stand alone
  'dexmed-spindles': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 50);
    casePanel.giveBolus('dexmedetomidine', 1, 'µg/kg', 10); // loaded over 10 min
    infuse(casePanel, 'dexmedetomidine', 'Dexmedetomidine', 0.7, 'µg/kg/h');
    sim.advance(900);
  },

  // Morisson 2026's suppressing quarter: an ordinary dose, a sensitive brain
  'elderly-sensitive-induction': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 75, true);
    casePanel.giveBolus('propofol', 1.3, 'mg/kg');
    casePanel.addEvent('laryngoscopy', 'Laryngoscopy');
    sim.advance(180);
  },

  // the elderly alpha dropout, as a matched pair: both are near 1 age-adjusted
  // MAC, so the dose is matched and only the brain differs. 2.2% at 30 is
  // 1.00 aaMAC; 1.4% at 90 is 0.93, the closest the dial gets to it.
  'young-alpha': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 30);
    setGas(casePanel, 'sevoflurane', 2.2);
    sim.advance(600);
  },

  'elderly-alpha': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 90);
    setGas(casePanel, 'sevoflurane', 1.4);
    sim.advance(600);
  },

  // the case the drug model was built for: three signatures on an aged brain
  'ninety-year-old': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 90);
    casePanel.setInhaled('sevoflurane', 1.4);
    infuse(casePanel, 'dexmedetomidine', 'Dexmedetomidine', 0.7, 'µg/kg/h');
    sim.advance(600);
    casePanel.giveBolus('ketamine', 0.5, 'mg/kg');
    casePanel.addEvent('incision', 'Incision');
    sim.advance(240);
  },

  // Schuller 2015's experiment, which is also figure 1b of the editorial this
  // was built from: a fully conscious volunteer, no hypnotic of any kind, one
  // intubating dose of rocuronium. The brain does not change. The muscle
  // leaves the recording, the blinks stop, and the index falls into the range
  // that is read as anaesthesia.
  'awake-paralysis': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 34);
    sim.advance(120); // an awake screen first, so the fall has something to fall from
    casePanel.giveBolus('rocuronium', 0.6, 'mg/kg');
    sim.advance(300);
  },

  // the other half of it: the same volunteer reversed. The index recovers
  // only when the muscle does, which is what Schuller 2015 reported.
  'awake-paralysis-reversed': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 34);
    sim.advance(60);
    casePanel.giveBolus('rocuronium', 0.6, 'mg/kg');
    sim.advance(300);
    casePanel.giveBolus('sugammadex', 4, 'mg/kg');
    sim.advance(180);
  },

  // the anaesthetised half of the editorial's figure 1, to put beside the
  // paralysed volunteer: a young adult on sevoflurane, fentanyl and
  // rocuronium during laparoscopy
  'sevoflurane-for-comparison': (controls) => {
    const { sim, casePanel } = controls;
    freshCase(controls, 34);
    casePanel.setInhaled('sevoflurane', 2.0);
    casePanel.giveBolus('fentanyl', 2, 'µg/kg');
    casePanel.giveBolus('rocuronium', 0.6, 'mg/kg');
    sim.advance(900);
    casePanel.addEvent('incision', 'Incision');
    sim.advance(180);
  },
};

/**
 * build the function a "Show me" button calls.
 * an unknown name returns false and leaves the current tab alone.
 * @param {() => void} openSimulator  switch to the Simulator tab
 * @param {object} controls           handed to the example
 */
export function createShowExample(openSimulator, controls, examples = EXAMPLES) {
  return (name) => {
    if (!Object.hasOwn(examples, name)) {
      console.warn(`no example named "${name}"`);
      return false;
    }
    openSimulator();
    examples[name](controls);
    return true;
  };
}
