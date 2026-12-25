// top-level tabs. each button names its panel in aria-controls; the panel ids
// are 'panel-' plus the tab key.
const PREFIX = 'panel-';
const STEP = { ArrowLeft: -1, ArrowRight: 1 };

export class Tabs {
  /** @param {HTMLElement} list  the role=tablist element, one button per tab */
  constructor(list) {
    this.buttons = [...list.querySelectorAll('[role=tab]')];
    for (const b of this.buttons) b.addEventListener('click', () => this.show(this.#key(b)));
    list.addEventListener('keydown', (e) => this.#onKey(e));
    this.show(this.#key(this.buttons[0]));
  }

  #key(button) {
    return button.getAttribute('aria-controls').slice(PREFIX.length);
  }

  show(key) {
    this.current = key;
    for (const b of this.buttons) {
      const on = this.#key(b) === key;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1; // one tab stop, arrows move within
      document.getElementById(PREFIX + this.#key(b)).hidden = !on;
    }
  }

  #onKey(e) {
    const n = this.buttons.length;
    const i = this.buttons.indexOf(e.target);
    let next;
    if (e.key in STEP) next = (i + STEP[e.key] + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    else return;
    e.preventDefault();
    this.buttons[next].focus();
    this.show(this.#key(this.buttons[next]));
  }
}
