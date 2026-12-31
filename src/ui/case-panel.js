// the case panel: patient age, drugs given at a time, and surgical events.
//
// owns a mutable case spec and rebuilds the pharmacodynamic source whenever it
// changes. createPharmacodynamics is pure and cheap, so rebuilding is simpler
// than mutating a live source, and it keeps at(t) a function of the orders
// given rather than of the order the buttons were pressed in.
import { createPharmacodynamics, DRUGS, SENSITIVITY } from '../pharmacodynamics.js';

// every drug has the same two controls, a bolus and an infusion, so the rows
// read alike. rate ranges are the clinical dialling range, so a resident can
// order a big infusion and see it land.
// overMin: a dose nobody pushes fast. dexmedetomidine is loaded over 10 min,
// and a fast push gives bradycardia and hypertension rather than the pattern
// being taught, so the panel gives it as ten minute-by-minute steps. That
// reaches the same effect-site peak about 5 min later, with a gentler front.
const IV = [
  {
    key: 'propofol', bolus: 2, unit: 'mg/kg',
    rate: 100, rateUnit: 'µg/kg/min', rateMin: 0, rateMax: 300, rateStep: 25,
  },
  {
    key: 'ketamine', bolus: 0.5, unit: 'mg/kg',
    rate: 20, rateUnit: 'µg/kg/min', rateMin: 0, rateMax: 100, rateStep: 5,
  },
  {
    key: 'dexmedetomidine', bolus: 1, unit: 'µg/kg', overMin: 10,
    rate: 0.7, rateUnit: 'µg/kg/h', rateMin: 0, rateMax: 1.5, rateStep: 0.1,
  },
  {
    // the old range ran to 5 µg/kg/min, which is 21 mg an hour in a 70 kg
    // adult: it was built around a reference rate that meant the high-dose
    // cardiac exposure, not a clinical one
    key: 'fentanyl', bolus: 2, unit: 'µg/kg',
    rate: 0.03, rateUnit: 'µg/kg/min', rateMin: 0, rateMax: 0.1, rateStep: 0.01,
  },
  {
    key: 'remifentanil', bolus: 1, unit: 'µg/kg',
    rate: 0.25, rateUnit: 'µg/kg/min', rateMin: 0, rateMax: 1, rateStep: 0.05,
  },
  // The blocking drugs change no band in the model, only the muscle and the
  // blinks, which is exactly the point of having them here. Infusion ranges
  // are the usual maintenance ones.
  {
    key: 'rocuronium', bolus: 0.6, unit: 'mg/kg',
    rate: 10, rateUnit: 'µg/kg/min', rateMin: 0, rateMax: 15, rateStep: 1,
  },
  {
    key: 'suxamethonium', bolus: 1, unit: 'mg/kg',
    rate: 50, rateUnit: 'µg/kg/min', rateMin: 0, rateMax: 100, rateStep: 10,
  },
  {
    key: 'vecuronium', bolus: 0.1, unit: 'mg/kg',
    rate: 1.5, rateUnit: 'µg/kg/min', rateMin: 0, rateMax: 2, rateStep: 0.5,
  },
  {
    key: 'cisatracurium', bolus: 0.15, unit: 'mg/kg',
    rate: 1.5, rateUnit: 'µg/kg/min', rateMin: 0, rateMax: 3, rateStep: 0.5,
  },
  {
    key: 'sugammadex', bolus: 4, unit: 'mg/kg',
    rate: 100, rateUnit: 'µg/kg/min', rateMin: 0, rateMax: 100, rateStep: 50,
  },
];

const VOLATILES = [
  { key: 'sevoflurane', steps: [0, 0.6, 1.0, 1.4, 1.8, 2.2, 2.6, 3.0] },
  { key: 'isoflurane', steps: [0, 0.4, 0.6, 0.8, 1.0, 1.2, 1.5] },
  { key: 'desflurane', steps: [0, 2, 3, 4, 5, 6, 7, 8] },
  { key: 'nitrousOxide', steps: [0, 50, 60, 70] },
];

const EVENT_BUTTONS = [
  ['laryngoscopy', 'Laryngoscopy'],
  ['intubation', 'Intubation'],
  ['incision', 'Incision'],
  ['retraction', 'Retraction'],
  ['closure', 'Closure'],
  ['extubation', 'Extubation'],
];

const el = (tag, props = {}, children = []) => {
  const node = document.createElement(tag);
  // a key with a dash is an attribute, not a property. Object.assign set
  // aria-label as a JS property, where it never reached the DOM, so none of
  // these controls had an accessible name and the examples' lookups by
  // aria-label silently missed.
  for (const [key, value] of Object.entries(props)) {
    if (key.includes('-')) node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children);
  return node;
};

const mmss = (t) => {
  const s = Math.max(0, Math.round(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export class CasePanel {
  /**
   * @param {HTMLElement} root     where to build the controls
   * @param {() => number} now     the simulated clock, in seconds
   * @param {(source) => void} onChange  hand the rebuilt source to the sim
   */
  constructor(root, now, onChange, onNote = () => {}) {
    this.now = now;
    this.onChange = onChange;
    this.onNote = onNote;
    this.ageYears = 50;
    this.weightKg = 70;
    this.sensitivity = SENSITIVITY.normal.value;
    this.doses = [];
    this.events = [];
    this.log = [];
    this.running = new Map(); // drug -> the open infusion or vaporiser segment
    this.#build(root);
    this.rebuild();
  }

  /** the source the simulation should be reading */
  get source() {
    return createPharmacodynamics({
      patient: {
        ageYears: this.ageYears,
        weightKg: this.weightKg,
        sensitivity: this.sensitivity,
      },
      doses: this.doses,
      events: this.events,
    });
  }

  rebuild() {
    this.current = this.source;
    this.onChange(this.current);
    this.#showAge();
    this.#showLog();
    this.refresh();
  }

  /** the note depends on the clock, not only on the orders, so main.js calls
   *  this as time passes; wash-in and washout change what is worth saying */
  refresh() {
    this.onNote(this.#teachingNote(this.current));
  }

  /** one line about what is on board now, read back from the model itself */
  #teachingNote(source) {
    if (this.doses.length === 0) {
      return 'Nothing is on board yet, so this is an awake trace. Give a drug, set '
        + 'the vaporiser, move the age, and watch the spectrogram. Turning the '
        + 'vaporiser off is what produces emergence.';
    }
    const p = source.at(this.now());
    const onBoard = Object.entries(p.detail.ce)
      .filter(([, ce]) => ce > 0.05)
      .map(([label]) => label);
    const idle = this.running.size > 0 ? 'Wash-in under way.' : 'Washing out.';
    const parts = [onBoard.length ? `On board: ${onBoard.join(', ')}.` : idle];
    if (this.sensitivity > 1) {
      parts.push('Sensitive brain: the same dose goes deeper, and an ordinary '
        + 'induction can suppress.');
    }
    if (p.suppression > 0.05) {
      parts.push(`Suppressed about ${Math.round(100 * p.suppression)}% of the time, `
        + 'which is deeper than surgery needs unless that is the goal.');
    } else if (p.spindle > 0.5) {
      parts.push('Spindles, not a propofol alpha: the index reads low here.');
    } else if (p.detail.sedation > 0.8) {
      parts.push('Read the spectrogram, not the index.');
    }
    return parts.join(' ');
  }

  /** age-adjusted MAC of a dialled percentage, for the readout */
  #mac(drug, percent) {
    const k = DRUGS[drug].kinetics;
    if (k.ageAdjusted === false) return percent / k.mac40.value;
    return percent / (k.mac40.value * 10 ** (-0.00269 * (this.ageYears - 40)));
  }

  note(text) {
    this.log.unshift({ t: this.now(), text });
    if (this.log.length > 14) this.log.pop();
  }

  /** a bolus, or, when the drug is one that is loaded slowly, the same dose
   *  as minute-by-minute steps over overMin minutes */
  giveBolus(drug, dose, unit, overMin = 0) {
    const n = overMin ? Math.round(overMin) : 1;
    const t0 = this.now();
    for (let i = 0; i < n; i++) {
      this.doses.push({ drug, kind: 'bolus', t: t0 + i * 60, dose: dose / n });
    }
    this.note(`${DRUGS[drug].label} ${dose} ${unit}`
      + (overMin ? ` over ${overMin} min` : ' bolus'));
    this.rebuild();
  }

  toggleInfusion(drug, rate, unit, button) {
    const open = this.running.get(drug);
    if (open) {
      open.until = this.now();
      this.running.delete(drug);
      this.note(`${DRUGS[drug].label} infusion off`);
      button.setAttribute('aria-pressed', 'false');
    } else if (rate > 0) {
      this.#startInfusion(drug, rate, unit);
      button.setAttribute('aria-pressed', 'true');
    }
    this.rebuild();
  }

  /** change the rate of a running infusion: close the segment, open a new one,
   *  so the history stays a list of what was actually running when */
  setRate(drug, rate, unit) {
    const open = this.running.get(drug);
    if (!open || open.rate === rate) return;
    open.until = this.now();
    this.running.delete(drug);
    if (rate > 0) this.#startInfusion(drug, rate, unit, 'now');
    else this.note(`${DRUGS[drug].label} infusion off`);
    this.rebuild();
  }

  #startInfusion(drug, rate, unit, word = '') {
    const segment = { drug, kind: 'infusion', t: this.now(), rate };
    this.doses.push(segment);
    this.running.set(drug, segment);
    this.note(`${DRUGS[drug].label} infusion ${word ? `${word} ` : ''}${rate} ${unit}`);
  }

  /** set a vaporiser or the nitrous oxide dial to an end-tidal percentage */
  setInhaled(drug, percent) {
    const open = this.running.get(drug);
    if (open) {
      open.until = this.now();
      this.running.delete(drug);
    }
    if (percent > 0) {
      const segment = { drug, kind: 'inhaled', t: this.now(), percent };
      this.doses.push(segment);
      this.running.set(drug, segment);
      this.note(`${DRUGS[drug].label} ${percent}%, ${this.#mac(drug, percent).toFixed(2)} aaMAC`);
    } else {
      this.note(`${DRUGS[drug].label} off`);
    }
    this.rebuild();
  }

  addEvent(kind, label) {
    this.events.push({ kind, t: this.now() });
    this.note(label);
    this.rebuild();
  }

  reset() {
    this.doses = [];
    this.events = [];
    this.log = [];
    this.running.clear();
    for (const b of this.root.querySelectorAll('[aria-pressed=true]')) {
      b.setAttribute('aria-pressed', 'false');
    }
    for (const s of this.root.querySelectorAll('select.dial')) s.value = '0';
    this.note('Nothing given');
    this.rebuild();
  }

  #showAge() {
    this.ageOut.textContent = `${this.ageYears} yr`;
    const open = this.running.get('sevoflurane') || this.running.get('isoflurane')
      || this.running.get('desflurane');
    this.macOut.textContent = open
      ? `${DRUGS[open.drug].label} ${open.percent}% is ${this.#mac(open.drug, open.percent).toFixed(2)} age-adjusted MAC`
      : 'MAC falls with age, so the same dialled percentage is a deeper anesthetic in an older patient.';
  }

  #showLog() {
    this.logList.replaceChildren(
      ...this.log.map((e) => el('li', {}, [el('span', { textContent: mmss(e.t) }), ` ${e.text}`])),
    );
  }

  #build(root) {
    this.root = root;
    this.ageOut = el('output', { id: 'age-out' });
    const age = el('input', {
      type: 'range', min: 18, max: 95, step: 1, value: this.ageYears, id: 'age',
    });
    age.addEventListener('input', () => {
      this.ageYears = Number(age.value);
      this.rebuild();
    });
    this.macOut = el('p', { className: 'mac' });

    // Morisson 2026: a quarter of patients over 70 burst-suppress after an
    // ordinary induction dose, at the same age as those who do not.
    const sensitive = el('input', { type: 'checkbox', id: 'sensitive' });
    sensitive.addEventListener('change', () => {
      this.sensitivity = sensitive.checked
        ? SENSITIVITY.vulnerable.value
        : SENSITIVITY.normal.value;
      this.note(sensitive.checked
        ? 'Sensitive brain phenotype on'
        : 'Ordinary sensitivity');
      this.rebuild();
    });

    const ivRow = el('div', { className: 'tools' });
    for (const d of IV) {
      const dose = el('input', {
        type: 'number', value: d.bolus, step: d.bolus / 4, min: 0, className: 'dose',
        'aria-label': `${DRUGS[d.key].label} bolus in ${d.unit}`,
      });
      const give = el('button', {
        type: 'button',
        textContent: `${DRUGS[d.key].label} bolus`,
      });
      give.addEventListener('click', () => this.giveBolus(d.key, Number(dose.value), d.unit, d.overMin));
      const rate = el('input', {
        type: 'number', value: d.rate, step: d.rateStep, min: d.rateMin, max: d.rateMax,
        className: 'dose',
        'aria-label': `${DRUGS[d.key].label} infusion rate in ${d.rateUnit}`,
      });
      const run = el('button', {
        type: 'button', textContent: 'Infuse', className: 'small',
        'aria-label': `${DRUGS[d.key].label} infusion on or off`,
      });
      run.setAttribute('aria-pressed', 'false');
      run.addEventListener('click', () => this.toggleInfusion(d.key, Number(rate.value), d.rateUnit, run));
      // while it is running, the box is the pump's dial
      rate.addEventListener('change', () => {
        this.setRate(d.key, Number(rate.value), d.rateUnit);
        if (!this.running.has(d.key)) run.setAttribute('aria-pressed', 'false');
      });
      ivRow.append(el('span', { className: 'drug' }, [
        el('span', {}, [give, dose, el('span', {
          className: 'unit',
          textContent: d.overMin ? `${d.unit} over ${d.overMin} min` : d.unit,
        })]),
        el('span', {}, [run, rate, el('span', { className: 'unit', textContent: d.rateUnit })]),
      ]));
    }

    const gasRow = el('div', { className: 'tools' });
    for (const v of VOLATILES) {
      const dial = el('select', { className: 'dial', 'aria-label': `${DRUGS[v.key].label} end-tidal percentage` });
      for (const p of v.steps) dial.add(new Option(p === 0 ? 'off' : `${p}%`, p));
      dial.addEventListener('change', () => this.setInhaled(v.key, Number(dial.value)));
      gasRow.append(el('label', {}, [`${DRUGS[v.key].label} `, dial]));
    }

    const eventRow = el('div', { className: 'tools' });
    for (const [kind, label] of EVENT_BUTTONS) {
      const b = el('button', { type: 'button', textContent: label, className: 'small' });
      b.addEventListener('click', () => this.addEvent(kind, label));
      eventRow.append(b);
    }
    const clear = el('button', { type: 'button', textContent: 'Clear the case', className: 'small' });
    clear.addEventListener('click', () => this.reset());
    eventRow.append(clear);

    this.logList = el('ol', { className: 'log', 'aria-label': 'What has been given' });

    root.replaceChildren(
      el('label', { className: 'age' }, ['Age ', age, this.ageOut]),
      el('label', { className: 'sensitive' }, [
        sensitive,
        ' Sensitive brain (burst-suppresses at an ordinary induction dose)',
      ]),
      this.macOut,
      el('h3', { textContent: 'Give a drug' }),
      ivRow,
      el('h3', { textContent: 'Vaporiser and nitrous oxide' }),
      gasRow,
      el('h3', { textContent: 'Events' }),
      eventRow,
      this.logList,
    );
  }
}
