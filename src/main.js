import { FS, CHANNELS } from './generator.js';
import { Simulation } from './simulation.js';
import { StateSource, STATES } from './states.js';
import { Monitor, clockText } from './ui/monitor.js';
import { BisPanel } from './ui/bis-panel.js';
import { Decomposition } from './ui/decompose.js';
import { CasePanel } from './ui/case-panel.js';
import { FEATURES } from './features.js';
import { Closeup } from './ui/closeup.js';
import { Tabs } from './ui/tabs.js';
import { PAGES, fillPage } from './ui/guide-pages.js';
import { createShowExample } from './examples.js';

const SPEEDS = [1, 5, 20];
const WINDOWS = [2, 5, 10, 20, 60]; // minutes
const SENSITIVITIES = [1, 2, 3, 4, 5, 10, 25, 50]; // µV/mm, from the manual
const $ = (id) => document.getElementById(id);

let speed = 1;
let paused = false;
let cursor = 0; // newest sample on screen

/** a case already under way, so the spectrogram has something to show */
function newCase(sim, source) {
  sim.advance(90);
  source.select('induction', sim.t);
  sim.advance(330);
  source.select('surgical', sim.t);
  sim.advance(60);
}

const source = new StateSource('awake');
const sim = new Simulation({ source, seed: Date.now() % 1e9 });
newCase(sim, source);
const monitor = new Monitor(sim);
const bisPanel = new BisPanel(sim, monitor);
const waves = new Decomposition(sim);
cursor = sim.n;

function press(group, active) {
  for (const b of group.children) b.setAttribute('aria-pressed', String(b === active));
}

function chooseState(key) {
  source.select(key, sim.t);
  // a state only shows if the waves are free to follow it
  waves.release();
  showState();
  showProgress();
}

function showProgress() {
  const { left, total } = source.remaining(sim.t);
  const { label, done } = source.state;
  const moving = left > 0;
  $('progress').value = moving ? 1 - left / total : 1;
  const s = Math.ceil(left);
  $('progress-text').textContent = moving
    ? `Moving to ${label.toLowerCase()}, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`
    : done ?? `${label} reached`;
  $('jump').disabled = !moving;
}

function showState() {
  const i = STATES.indexOf(source.state);
  press($('states'), $('states').children[i]);
  $('note').textContent = source.state.note;
}

for (const s of STATES) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = s.label;
  b.addEventListener('click', () => chooseState(s.key));
  $('states').append(b);
}
showState();

// drugs, age and events, as an alternative to the preset states. the panel
// hands back a rebuilt source whenever an order changes; while the preset
// states are driving, the rebuilt source is kept but not installed.
let caseMode = false;
let caseNote = '';
const casePanel = new CasePanel(
  $('case-panel'),
  () => sim.t,
  (next) => { if (caseMode) sim.setSource(next); },
  (text) => {
    caseNote = text;
    if (caseMode) $('note').textContent = text;
  },
);

function setMode(wantCase) {
  caseMode = wantCase;
  // the progress bar and Jump button describe the preset state machine, which
  // is idle while a case is running
  document.querySelector('.progress').hidden = wantCase;
  $('states').hidden = wantCase;
  $('case-panel').hidden = !wantCase;
  press($('modes'), $(wantCase ? 'mode-case' : 'mode-states'));
  // either way, the new source only shows if the waves are free to follow it
  waves.release();
  if (wantCase) {
    sim.setSource(casePanel.source);
    $('note').textContent = caseNote;
  } else {
    // pick the preset back up from where the case left the EEG, so the
    // switch does not jump
    source.select(source.state.key, sim.t);
    sim.setSource(source);
    showState();
    showProgress();
  }
}
$('mode-states').addEventListener('click', () => setMode(false));
$('mode-case').addEventListener('click', () => setMode(true));

for (const s of SPEEDS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = `${s}×`;
  b.setAttribute('aria-label', `${s} times real speed`);
  b.addEventListener('click', () => {
    speed = s;
    cursor = sim.n;
    press($('speeds'), b);
    $('speed-flag').textContent = s > 1 ? `${s}× speed, traces sampled` : '';
  });
  $('speeds').append(b);
}
press($('speeds'), $('speeds').children[0]);

function setPaused(want) {
  paused = want;
  $('pause').textContent = paused ? 'Resume' : 'Pause';
  $('hint').textContent = paused
    ? 'Paused. Slider changes show up in the waves once you resume.' : '';
}
$('pause').addEventListener('click', () => {
  setPaused(!paused);
  if (!paused) closeup.show(false); // it only makes sense on a frozen trace
});
$('jump').addEventListener('click', () => {
  // a minute past the end, since the suppression ratio looks back 60 s
  sim.advance(source.remaining(sim.t).left + 60);
  cursor = sim.n;
  showProgress();
});
$('skip').addEventListener('click', () => {
  sim.advance(60);
  cursor = sim.n;
});
// a reload is the simplest full reset, and gives a new random seed
$('restart').addEventListener('click', () => location.reload());

$('chart-speed').addEventListener('click', () => {
  monitor.settings.speed = monitor.settings.speed === 30 ? 15 : 30;
});
$('sensitivity').addEventListener('click', () => {
  const i = SENSITIVITIES.indexOf(monitor.settings.uvPerMm);
  monitor.settings.uvPerMm = SENSITIVITIES[(i + 1) % SENSITIVITIES.length];
});
$('view').addEventListener('click', () => {
  const analog = !monitor.settings.analog;
  monitor.settings.analog = analog;
  $('gauges').hidden = !analog;
  document.querySelector('.params').hidden = analog;
  $('view').textContent = analog ? 'Trend view' : 'Analog view';
});

function zoom(step) {
  const i = WINDOWS.indexOf(monitor.settings.windowMin) + step;
  monitor.settings.windowMin = WINDOWS[Math.max(0, Math.min(WINDOWS.length - 1, i))];
  $('window').textContent = `${monitor.settings.windowMin} min`;
}
$('bis-show').addEventListener('click', () => bisPanel.show(!bisPanel.on));
bisPanel.show(false);

$('zoom-in').addEventListener('click', () => zoom(-1));
$('zoom-out').addEventListener('click', () => zoom(1));
zoom(0);

function options(id, values, unit, key) {
  for (const v of values) $(id).add(new Option(`${v}${unit}`.replace('-', '−'), v));
  $(id).value = monitor.settings[key];
  $(id).addEventListener('change', () => { monitor.settings[key] = Number($(id).value); });
}
options('db-hi', [5, 10, 15, 20, 25, 30, 35, 40], ' dB', 'dbHi');
options('db-lo', [-40, -35, -30, -25, -20, -15, -10, -5], ' dB', 'dbLo');
options('hz-max', [], '', 'hzMax');
$('settings-open').addEventListener('click', () => { $('settings').hidden = !$('settings').hidden; });
$('settings-close').addEventListener('click', () => { $('settings').hidden = true; });

CHANNELS.forEach((name, i) => $('channel').add(new Option(name, i)));
$('channel').addEventListener('change', () => {
  waves.setChannel(Number($('channel').value));
  $('hold').textContent = 'Keep this curve to compare';
});
$('span').addEventListener('change', () => { waves.span = Number($('span').value); });
$('magnify').addEventListener('change', () => { waves.magnify = $('magnify').checked; });
$('alpha-delta').addEventListener('click', () => waves.only(['alpha', 'slow', 'delta']));
$('all-on').addEventListener('click', () => waves.allOn());
$('release').addEventListener('click', () => waves.release());
$('hold').addEventListener('click', () => {
  $('hold').textContent = waves.toggleKept() ? 'Remove dashed curve' : 'Keep this curve to compare';
});

// pattern labels: the switches live here, the drawing in the monitor and the
// spectrum, and the detecting in src/features.js
const labels = monitor.labels;
waves.labels = labels;
for (const f of FEATURES) {
  labels.show.add(f.key);
  const box = document.createElement('label');
  box.className = 'kind';
  box.innerHTML = `<input type="checkbox" checked><i style="background:${f.color}"></i>${f.label}`;
  const input = box.querySelector('input');
  input.setAttribute('aria-label', `Mark ${f.label.toLowerCase()}`);
  input.addEventListener('change', () => {
    if (input.checked) labels.show.add(f.key);
    else labels.show.delete(f.key);
  });
  $('label-kinds').append(box);
}
$('label-on').addEventListener('change', () => {
  labels.on = $('label-on').checked;
  if (!labels.on) $('label-tip').hidden = true;
});
$('label-quiz').addEventListener('change', () => {
  labels.quiz = $('label-quiz').checked;
  labels.revealed.clear();
});

// closing the close-up puts the clock back as it was found
const closeup = new Closeup(sim, labels);
let pausedBefore = false;
$('closeup-open').addEventListener('click', () => {
  if (!closeup.open) pausedBefore = paused;
  closeup.show(!closeup.open);
  setPaused(closeup.open || pausedBefore);
});

// with the close-up open, the spectrogram picks the minute it shows
$('dsa').addEventListener('click', (event) => {
  if (!closeup.open) return;
  const t = monitor.timeAt(event.clientX - $('dsa').getBoundingClientRect().left);
  if (t !== null) closeup.lookAt(t);
});

function chipUnder(event) {
  const box = $('eeg').getBoundingClientRect();
  return monitor.chipAt(event.clientX - box.left, event.clientY - box.top);
}
$('eeg').addEventListener('mousemove', (event) => {
  const chip = chipUnder(event);
  const tip = $('label-tip');
  tip.hidden = !chip;
  if (chip) {
    tip.textContent = chip.hidden
      ? 'Click to see what this is, and why.'
      : `${chip.feature.label}: ${chip.feature.evidence}`;
  }
});
$('eeg').addEventListener('mouseleave', () => { $('label-tip').hidden = true; });
$('eeg').addEventListener('click', (event) => {
  const chip = chipUnder(event);
  if (chip?.hidden) labels.revealed.add(chip.key);
});

for (const [key, headings] of Object.entries(PAGES)) fillPage($(`panel-${key}`), headings);
const tabs = new Tabs(document.querySelector('.tabs'));
const showExample = createShowExample(
  () => tabs.show('simulator'),
  { sim, waves, casePanel, chooseState, setMode },
);
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-example]');
  if (!button || !showExample(button.dataset.example)) return;
  cursor = sim.n; // an example may have skipped ahead
  $('tab-simulator').focus(); // the button just clicked is now hidden
  scrollTo(0, 0);
});

let last = performance.now();
let lastSync = 0;
function frame(now) {
  // after a hidden tab or a stall, carry on instead of catching up
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  // on another tab the clock stands still and the canvases have no size. this
  // is separate from `paused`, so a case paused by hand is still paused on return
  if (tabs.current !== 'simulator') {
    requestAnimationFrame(frame);
    return;
  }
  if (!paused) {
    sim.advance(dt * speed);
    if (speed === 1) cursor = sim.n;
    else {
      // when sped up, show stretches at true speed and jump ahead between
      // them; a sweep running at 20x would be unreadable
      cursor += Math.round(dt * FS);
      if (sim.n - cursor > 30 * FS) cursor = sim.n - 4 * FS;
    }
  }
  if (now - lastSync > 200) {
    if (caseMode) casePanel.refresh();
    waves.sync();
    if (!caseMode) showProgress();
    $('clock').textContent = clockText(sim.t);
    lastSync = now;
  }
  closeup.draw(waves.channel);
  monitor.look = closeup.span;
  monitor.draw(cursor);
  bisPanel.draw();
  waves.draw(cursor);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
