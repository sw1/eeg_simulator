// text of the Instructions tab: how to work the app, control by control.
// what the patterns mean belongs in the Teaching guide, not here.
//
// names in <b> are the labels on the screen, so change both together. preset
// times are read from states.js; every other number is typed by hand.
import { STATES } from '../states.js';

const minSec = (s) => (s < 60 ? `${s} s` : `${s / 60} min`);
const table = (head, rows) => `<div class="scroll"><table>
  <thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(([name, ...rest]) => `<tr><th scope="row">${name}</th>${
    rest.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

export const INSTRUCTIONS = [
  {
    title: 'Quick start',
    html: `
      <ol>
        <li>Open the <b>Simulator</b> tab. A case is already running at surgical depth,
          so there is something on the screen from the start.</li>
        <li>Under <b>Preset states</b>, press <b>Burst suppression</b>, then
          <b>Jump to it</b>. The monitor moves to the finished state.</li>
        <li>Press <b>Surgical depth</b> and <b>Jump to it</b> to go back. In the wave
          panel, drag the Delta <b>Amount</b> slider to the right. The Delta row, the
          sum, the monitor and the power spectrum all change together.</li>
        <li>Press <b>Clear changes</b> to hand the sliders back to the simulation.</li>
        <li>Press <b>Drugs, age and events</b> to run your own case instead.</li>
      </ol>
      <p>The simulator is for teaching only. All of its signals are generated, and its
        index is not Masimo's PSi.</p>`,
  },
  {
    title: 'Preset states',
    html: `
      <p>Each preset moves the EEG gradually from wherever it is now. The bar underneath
        shows the time left, in simulated time. <b>Jump to it</b> skips to one minute
        after the state is reached, because the suppression ratio looks back over a
        minute. Choosing a preset also clears anything you changed by hand in the wave
        panel.</p>
      ${table(['Preset', 'Time to reach it'],
    STATES.map((s) => [s.label, minSec(s.steps.at(-1)[0])]))}
      <p>Emergence ends at the same settings as Awake.</p>`,
  },
  {
    title: 'Time controls',
    html: table(['Control', 'What it does'], [
      ['Pause', 'Stops the clock. Press <b>Resume</b> to carry on.'],
      ['1×, 5×, 20×', 'Sets how fast simulated time runs. Above 1×, the four traces show samples at true speed and skip ahead between them, while the spectrogram and trends keep every moment.'],
      ['Skip 1 min', 'Moves the simulation ahead one minute at once. It works while paused.'],
      ['Restart', 'Reloads the page: new signal, no drugs given, all settings back to their defaults.'],
    ]) + '<p>The clock also stops while you are on this tab or the Teaching guide, and picks up where it left off.</p>',
  },
  {
    title: 'The monitor',
    html: table(['Part', 'What it shows'], [
      ['L1, R1, L2, R2', 'The four frontal channels, two on each side. Dotted lines are one second apart.'],
      ['mm/sec button', 'Under the traces, left. Switches the chart speed between 30 and 15 mm/sec.'],
      ['µV/mm button', 'Under the traces, right. Each press steps through 1, 2, 3, 4, 5, 10, 25 and 50 µV/mm, then starts again. A larger number draws smaller waves.'],
      ['PSi sim', 'The simulated index, 0 to 100. The shaded band on its trend runs from 25 to 50.'],
      ['EMG', 'Muscle activity as a percentage, measured from 50 to 110 Hz.'],
      ['SR', 'Suppression ratio: the percentage of the last minute that was flat. Its trend is drawn upside down, with 0 at the top.'],
      ['ARTF', 'The percentage of the last minute rejected as artifact.'],
      ['SEFL, SEFR', 'Spectral edge, left and right: 95% of the power between 0.5 and 30 Hz lies below this frequency. It shows -- while the trace is flat, and until an artifact has left the last 4 seconds.'],
      ['Spectrogram', 'Left side on top, right side mirrored below, newest on the right. Color is power, on the scale at the right edge. The white line is the spectral edge.'],
      ['ASYM', 'The strip between the two halves. Bars point up when the left side has more power and down when the right has.'],
      ['White columns', 'Epochs of 1.2 seconds rejected as artifact.'],
      ['Black columns', 'Epochs that were mostly flat, with a blue tick at 0 Hz.'],
      ['Show a BIS monitor', 'Adds a second, smaller monitor underneath with a BIS-style number, its own 40 to 60 band, and the simulated index drawn faintly behind it. Press again to hide it.'],
      ['BIS derived', 'On that second monitor: the simulated index mapped onto a BIS scale using published measurements of the two indices recorded together. It is not Aspect\'s algorithm. The small number beside it is how far it sits above or below the PSi number.'],
      ['Analog view', 'Swaps the trends for gauges. Press <b>Trend view</b> to swap back.'],
      ['Display settings', 'Sets the upper and lower limits of the color scale in dB, and the top frequency (30 or 40 Hz). This changes the picture only, not the signal.'],
      ['− and +', 'Sets how much time the trends and spectrogram cover: 2, 5, 10, 20 or 60 minutes.'],
    ]) + '<p>The numbers update every 1.2 seconds of simulated time.</p>',
  },
  {
    title: 'Splitting the trace into waves',
    html: `
      <p>Each row is one frequency band. The bands plus <b>The rest</b> (background noise,
        muscle and blinks) add up exactly to the <b>Sum</b>, which is the channel on
        the monitor.</p>
      ${table(['Control', 'What it does'], [
    ['Check box', 'Takes one wave out of the signal, or puts it back.'],
    ['Amount, Frequency', 'Sets that wave by hand. Its number turns bold, and the slider stops following the simulation until you clear it.'],
    ['Shaded track', 'How far a slider still has to travel, with a tick where it is heading. A slider you have set by hand has none.'],
    ['Suppression', 'Switches the whole signal off for that share of the time, from 0 to 95%.'],
    ['Alpha largest on', 'Makes alpha largest on the crests or in the troughs of the slow wave, or neither, which is the usual setting. It changes the trace but not the spectrum. Choosing a state or switching to a case sets it back to Neither.'],
    ['Alpha + slow and delta only', 'Takes out theta, beta and gamma.'],
    ['All waves on', 'Checks every wave again and leaves your slider settings alone.'],
    ['Clear changes', 'Undoes everything set by hand here: sliders, suppression, alpha timing and waves taken out. It is gray when there is nothing to undo.'],
    ['Channel', 'Picks the channel shown in the rows and in the power spectrum.'],
    ['Show', 'Sets how many seconds the rows cover: 2, 4 or 8.'],
    ['Magnify small waves', 'Enlarges the rows so that small waves are visible. The sum stays at its true scale.'],
  ])}`,
  },
  {
    title: 'Close-up of a frozen trace',
    html: `
      <p>Press <b>Close-up</b> beside <b>Pause</b>. The clock stops, and eight seconds of
        the channel chosen in the wave panel open above the wave rows, next to a
        ready-made example drawn at the same scale: steady propofol alpha beside
        spindles, large slow waves beside burst suppression, and alpha on the crests beside
        alpha in the troughs. An artifact is shown next to the nearest clean stretch of your
        own case instead, or a ready-made one if that minute has none.</p>
      ${table(['Part', 'What it does'], [
    ['Top trace', 'The signal as the monitor has it, enlarged.'],
    ['Bottom trace', 'For spindles, the same eight seconds with only about 9 to 15 Hz kept, and an outline of how its size rises and falls. For bursts, the same eight seconds magnified around zero, with the ±5 µV that counts as flat shaded. For alpha on slow waves, only about 8 to 13 Hz, with the slow wave as a dark line over it. For artifacts, the index and spectral edge the monitor showed every 1.2 seconds: rejected cells are white, and a gray index is an old one being held.'],
    ['Shading', 'Where a spindle, a flat stretch or an artifact was found, or where the slow wave is above zero. Like the markers, this is measured from the signal, so it can miss one or be wrong.'],
    ['Waves', 'Takes the stretch you were looking at apart into the six waves and the rest (noise, muscle, blinks). Uncheck a wave to remove it, or drag its amount from 0 to 3 times what it was. The dark trace and spectrum are what is left, over the gray originals. This changes the frozen picture only, not the running case or its index. <b>Put every wave back</b> undoes it, and so does closing the close-up. Not available in a quiz until you press <b>Show the names</b>.'],
    ['Earlier minute, Later minute', 'The close-up looks at one minute at a time and opens on the newest. These move it, back to ten minutes ago, which is as far as the app keeps the trace. A white box on the spectrogram shows which minute it is.'],
    ['Tapping the spectrogram', 'While the close-up is open, jumps to the minute around the time you tap, or the nearest one still kept, and opens on the spindle, burst or artifact closest to it. Where there are none, and in <b>Waves</b>, it opens on the time itself. Tap on both sides of a change in color to compare the waves before and after it.'],
    ['Back, Forward', 'Step through the spindles, the starts of bursts, or the artifacts found in that minute. It opens on the largest spindle or artifact, or on the burst after the longest flat stretch. With no spindles or bursts to land on, and for alpha on slow waves and waves, they step four seconds at a time.'],
    ['Bursts, Spindles, Alpha on slow waves, Artifact', 'Switches between the patterns. Bursts is gray when that minute holds no flat stretch, and Artifact when no channel went past 140 µV. It opens on bursts if there are any, then on alpha if it follows the slow wave, then on spindles, then on artifacts. A pattern you pick stays picked from minute to minute, as long as the minute has it.'],
    ['Spectra', 'For alpha on slow waves, the two examples on one set of axes. They match, because the spectrum does not record when in the slow wave the alpha came.'],
    ['Show the names', 'Appears when <b>Quiz</b> is checked, which hides the names, the shading of spindles, flat stretches and artifacts, and the pattern switch until you press it.'],
  ])}
      <p>Press <b>Close-up</b> again to close it and carry on. <b>Resume</b> closes it
        too. To see spindles, press <b>Load the dexmedetomidine case</b> in the Teaching
        guide first. To see bursts, choose <b>Burst suppression</b> under <b>Preset
        states</b> and wait a minute. To see alpha follow the slow wave in your own case,
        choose <b>Surgical depth</b>, set <b>Alpha largest on</b> to <b>Crests</b> or
        <b>Troughs</b>, and press <b>Skip 1 min</b>. To see an artifact, choose
        <b>Awake</b> and wait for a blink.</p>`,
  },
  {
    title: 'Power spectrum, and comparing two',
    html: `
      <p>The spectrum under the rows is measured from the sum, with each band in the
        color of its row.</p>
      <ol>
        <li>Wait for the spectrum to settle, then press <b>Keep this curve to
          compare</b>. The curve stays as a dashed line.</li>
        <li>Change something: a slider, a preset or a drug. The live spectrum moves and
          the dashed line does not.</li>
        <li>Press <b>Remove dashed curve</b> when you are done. Changing the channel
          also removes it.</li>
      </ol>`,
  },
  {
    title: 'Pattern markers and the quiz',
    html: `
      <p>Open <b>Mark patterns on the monitor</b> in the wave panel. Markers are off until
        you check <b>Mark them</b>.</p>
      ${table(['Control', 'What it does'], [
    ['Mark them', 'Labels any pattern found now at the top right of the traces, puts colored ticks along the top of the left spectrogram for as long as it lasts, and points to its peak on the power spectrum.'],
    ['Row flags', 'With <b>Mark them</b> checked, a colored bar and the pattern\'s name also appear on the wave row it lives in: spindles and steady alpha on Alpha, theta hump on Theta. Fast activity and bursts have no row flag.'],
    ['Pattern switches', 'Choose which patterns to mark: spindles, steady alpha, theta hump, fast activity and bursts.'],
    ['Hovering a label', 'Shows what in the signal set the marker off.'],
    ['Quiz', 'Replaces each name with <b>What is this?</b> Decide, then click the label to see the name. Row flags read <b>Pattern found</b> until you do. Uncheck and check <b>Quiz</b> to hide the names again.'],
  ])}
      <p>The quiz needs <b>Mark them</b> checked too. Markers are measured from the
        signal, so they can be wrong.</p>`,
  },
  {
    title: 'Drugs, age and events',
    html: `
      <p>This mode starts awake with nothing given. Everything you press takes effect at
        the current time on the simulated clock.</p>
      ${table(['Control', 'What it does'], [
    ['Age', '18 to 95 years. Changing it recalculates the whole case, including drugs already given.'],
    ['Sensitive brain', 'Makes the same doses act more strongly. It also recalculates the whole case.'],
    ['Bolus', 'Type a dose in the box beside the drug, then press its bolus button. Every press gives another dose. Dexmedetomidine is given over 10 minutes.'],
    ['Infuse', 'Starts an infusion at the rate in the box beside it, and stops it when pressed again. The button is filled in while the infusion runs. An infusion includes its own loading, so it builds up over 5 to 15 minutes.'],
    ['Changing a rate', 'Type the new rate while the infusion runs, then press Enter or click elsewhere. A rate of 0 stops it.'],
    ['Vaporiser and nitrous oxide', 'Pick an end-tidal percentage, or <b>off</b>. It takes effect at once and washes in from there. The line under the age shows the age-adjusted MAC.'],
    ['Events', 'Laryngoscopy, intubation, incision, retraction, closure and extubation. Each press adds one, and its effect fades by itself.'],
    ['The list at the bottom', 'What was given and when, in minutes since the simulation began, newest first. It keeps the last 14 entries.'],
    ['Clear the case', 'Removes every drug and event and stops all infusions. Age, <b>Sensitive brain</b> and the numbers in the boxes stay.'],
  ])}
      <p>Switching back to <b>Preset states</b> keeps your case, and its drugs go on
        washing in and out while you are away. Switching either way clears anything set
        by hand in the wave panel.</p>`,
  },
  {
    title: 'Three exercises',
    html: `
      <h3>1. See what one wave adds</h3>
      <ol>
        <li>Press <b>Surgical depth</b>, then <b>Jump to it</b>.</li>
        <li>Press <b>Keep this curve to compare</b>.</li>
        <li>Drag the Delta <b>Amount</b> slider to about 20 µV and wait ten seconds. The
          spectrum rises above the dashed line between 1 and 4 Hz.</li>
        <li>Uncheck Delta and compare again. Press <b>Clear changes</b> to finish.</li>
      </ol>
      <h3>2. Run a short case</h3>
      <ol>
        <li>Press <b>Drugs, age and events</b>, then <b>Clear the case</b>. Set the speed
          to 5×.</li>
        <li>Give a propofol bolus at the dose shown. Set sevoflurane to 1.8%.</li>
        <li>Press <b>Intubation</b>, then <b>Skip 1 min</b> until ten minutes have
          passed.</li>
        <li>Turn sevoflurane <b>off</b> and skip ahead another 20 minutes.</li>
        <li>Press <b>+</b> under the spectrogram until the window reaches 60 min to see
          the whole case. Then repeat it with a different age.</li>
      </ol>
      <h3>3. Quiz yourself on the markers</h3>
      <ol>
        <li>Press <b>Preset states</b>, then <b>Surgical depth</b> and <b>Jump to
          it</b>.</li>
        <li>Open <b>Mark patterns on the monitor</b>, and check <b>Mark them</b> and
          <b>Quiz</b>.</li>
        <li>Name the pattern behind each <b>What is this?</b> label, click it to check, then
          hover to see the reason.</li>
        <li>Do the same with <b>Burst suppression</b>.</li>
      </ol>`,
  },
  {
    title: 'If something looks wrong',
    html: `
      <h3>A slider looks stuck</h3>
      <ul>
        <li>It may still be moving. Presets take up to four minutes, and the shaded track
          shows how far a slider has to go. Use <b>Jump to it</b> or a faster speed.</li>
        <li>The simulation may be paused. Look for <b>Resume</b>.</li>
        <li>The slider may be set by hand, which shows as a bold number. Press
          <b>Clear changes</b>.</li>
        <li>The new state may match the old one. Emergence ends at the awake settings, so
          choosing Awake after it moves nothing.</li>
      </ul>
      <h3>I moved a slider and the waves did not change</h3>
      <p>While paused, a change shows only after you press <b>Resume</b>. The spectrum and
        the numbers average over several seconds, so give them a moment.</p>
      <h3>There are white columns in the spectrogram</h3>
      <p>Those epochs were rejected as artifact because the signal went above 140 µV.
        Blinks do this when awake. Very large slow or delta sliders can do it too.</p>
      <h3>The index is not moving</h3>
      <p>It holds its last frequency reading while the signal is flat, and until an artifact has
        left the last 4 seconds.</p>
      <h3>The index changed when I took waves out</h3>
      <p>The index and spectral edge are measured from whatever is left in the signal.
        Press <b>All waves on</b>.</p>
      <h3>A drug seems to do nothing</h3>
      <p>Drugs take time to act, so skip ahead a minute or two. Check that no slider is set
        by hand, because a new drug does not clear those.</p>
      <h3>My case disappeared</h3>
      <p>Reloading the page restarts the simulation, just like <b>Restart</b>. Nothing is
        saved between visits.</p>`,
  },
];
