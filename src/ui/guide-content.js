// The Teaching guide tab, written as data so it can be checked by tests and
// rendered without innerHTML. Nothing here reads the model at run time, so any
// number quoted below is a number somebody has to keep in step with the code;
// the ones that matter are asserted in test/guide-content.test.js.
//
// Honesty rules this text follows, and should keep following:
//   - say which drug effects are measured, which are opinion and which are
//     assumed, and do not round the share of measured parameters up;
//   - cite only what has actually been read, and say when only the abstract
//     was read;
//   - state the known mismatches with the literature rather than hide them.
// The provenance of every parameter is in docs/pharmacodynamics.md, which is
// the authority; this page summarises it.

const PHARM = 'https://github.com/sw1/eeg_simulator/blob/main/docs/pharmacodynamics.md';

export const GUIDE = [
  {
    id: 'purpose',
    title: 'What this simulator is for',
    blocks: [
      { p: 'This is a caricature of an intraoperative EEG monitor, built so that a resident can change one thing at a time and watch what happens. A real case gives you a drug, an age, a surgeon and a patient all at once, and the spectrogram you end up looking at is the sum of them. Here you can hold everything still, add slow waves on their own, take the alpha away, age the same patient from 30 to 90, or give ketamine on top of a volatile and see which way each number moves.' },
      { p: 'Two habits are worth taking away from it. The first is to read the raw trace and the spectrogram rather than the index alone. The second is to know what the index is made of, so that when it disagrees with the trace you can say why.' },
      { p: '**It is not a patient, and it is not a monitor.** The waveform is synthesised from a handful of band-limited oscillators, the index is a formula written for this project, and most of the drug parameters are assumptions. Treat every number on the screen as a teaching illustration, and nothing on this page as a clinical recommendation.' },
      { note: 'No patient data of any kind went into this. Every parameter comes from published group averages, from a standard clinical reference value, or from a modelling choice someone made and labelled as one.' },
    ],
  },
  {
    id: 'signal',
    title: 'How the signal is made, measured and scored',
    blocks: [
      { p: 'Knowing the chain matters, because almost every teaching point on this page is really a point about one of its links.' },
      {
        ordered: [
          '**A patient state becomes parameters.** A preset state, or a case built from drugs, age and events, produces one object per instant: an amplitude, a centre frequency and a bandwidth for each of six bands, plus background noise, spindling, suppression, muscle activity, blinks and left-right asymmetry.',
          '**Parameters become samples.** Each band is a narrow-band random process, not a sine wave, so it wanders in amplitude and phase the way real rhythms do. The four channels share a state but get their own noise. Sampling is 250 Hz.',
          '**Samples become numbers.** Every 1.2 s the last 4 s of each channel goes through a multitaper spectrum. Left is L1 and L2 averaged, right is R1 and R2, and the spectrogram, the spectral edge, the suppression ratio, the asymmetry, the EMG and the index all come from there.',
        ],
      },
      { p: 'The important consequence is that **nothing on the monitor is read back from the settings**. If you mute the alpha wave with its checkbox, the index does not know that you did; it only sees a signal with no alpha in it, and it moves the way a real index would. That is the whole reason the chain is built this way, and it is what makes the index possible to fool.' },
      { sub: 'The index, and why it is not PSi' },
      { p: 'Masimo\'s Patient State Index is proprietary. Masimo describes it as a processed parameter related to anaesthetic effect that takes account of, among other things, power in several frequency bands, symmetry and synchronisation between regions, and inhibition of parts of the frontal cortex. None of that is published as an equation, so none of it is implemented here.' },
      { p: 'What this simulator shows instead is a deliberately simple stand-in: the ratio of 20 to 45 Hz power to 0.5 to 14 Hz power in decibels, pushed through a logistic curve, taking the median of the last ten epochs, and multiplied by one minus the suppression ratio. The constants were hand-set so the awake preset reads above 80 and surgical depth reads in the twenties to forties, which is roughly where PSi sits clinically. It is labelled `PSi sim` on the screen for that reason.' },
      { p: 'There is a second term, and it is there to reproduce a known failure rather than to improve the number. With no muscle detected in the signal, the index cannot read above 47 however fast the EEG is; the limit lifts as muscle returns, and it never bites at anaesthetic depths because the ratio has already put the number below it. That is how a paralysed awake patient reads as anaesthetised here, which is what happens on every device that has been tested for it. See the section on paralysis.' },
      { p: 'That stand-in is crude, and being crude is useful. A ratio of fast power to slow power is the honest core of what every depth index does, and most of the ways the real indices fail are already visible in it.' },
      { sub: 'What the other numbers mean' },
      {
        table: {
          head: ['Number', 'Here', 'On a SedLine'],
          rows: [
            ['SR', 'Share of the last 60 s spent flat, where flat is under 5 µV for at least 0.5 s', 'Suppression ratio, the share of time the frontal cortex is electrically suppressed, 0 to 100%'],
            ['EMG', 'Root power from 50 to 110 Hz, where this signal has muscle and almost no simulated EEG', 'Detected muscle activity, 0 to 100%'],
            ['ARTF', 'Share of recent epochs with a sample over 140 µV', 'How much non-cerebral and environmental noise is detected, 0 to 100%'],
            ['SEFL, SEFR', '95% spectral edge of the left and right spectra, over 0.5 to 30 Hz. Blank while the last 4 s hold a sample over 140 µV', '95% spectral edge, drawn as a white line on each side of the DSA'],
          ],
        },
      },
      { note: 'Decibels here are relative to 1 µV²/Hz, so the default colour range of −15 to 20 dB is not the same scale as the monitor at your workstation. Compare bands within one spectrogram, not absolute colours between this and a real screen.' },
    ],
  },
  {
    id: 'monitor',
    title: 'Reading the monitor',
    blocks: [
      { p: 'Work down the screen in the same order every time, and the index becomes the last thing you look at rather than the first.' },
      {
        ordered: [
          '**The four traces.** Amplitude first: an awake frontal trace is small and busy, a surgical one is large and slow. Then look for anything that is not brain, which on a frontal montage mostly means blinks and frontalis muscle.',
          '**The suppression ratio and the black columns.** Any suppression at all is a finding. It means the dose has gone past what unconsciousness needs, unless suppression is the goal.',
          '**The spectrogram.** This is where the drug signature lives, and where a change of state shows up a minute before you would notice it in the sweep.',
          '**The spectral edge and the asymmetry.** A falling edge means the power is moving down the spectrum. A persistent left-right difference is worth explaining, although in this simulator it only appears when you ask for it.',
          '**The index, last.** Ask whether it agrees with the four things above. When it does not, the trace is usually right.',
        ],
      },
      { p: 'The sweep speed and the amplitude scale are configurable, just as they are on the real device, and both change what you think you are seeing. A trace at 50 µV/mm looks flat whatever the patient is doing.' },
      { example: 'surgical-alpha', label: 'Show me a surgical-depth screen' },
    ],
  },
  {
    id: 'spectrogram',
    title: 'Reading the spectrogram',
    blocks: [
      { p: 'The spectrogram, or density spectral array, is a stack of power spectra laid side by side: time runs left to right, frequency runs up the left side and down the right, and colour is power in decibels. One column here is 1.2 s of signal. It is the single most useful thing on the screen, because a pattern that takes a paragraph to describe in the time domain is one shape in the frequency domain.' },
      {
        list: [
          '**Awake.** Low, flat and diffuse, with power spread into beta and gamma, and white vertical streaks where blinks and muscle trip the artifact detector.',
          '**Surgical depth on propofol or a volatile.** Two warm bands, a broad one under about 4 Hz and a narrow one near 10 Hz, with a cooler gap between them. Recognising that pair is most of the skill.',
          '**Burst suppression.** Black columns interrupting the pattern, with the suppression ratio climbing behind them.',
          '**Emergence.** The slow band fades, the alpha band drifts upward in frequency and thins out, and power returns above 13 Hz. Muscle comes back last.',
        ],
      },
      { p: 'Two display settings change the picture rather than the patient. The decibel range sets how much of the dynamic range you can see at once: too narrow and everything saturates, too wide and the alpha band disappears into the background. The frequency ceiling decides whether you can see fast activity at all, which matters mostly for ketamine.' },
      { p: 'The simulator also marks patterns on the sweep when you switch the labels on. Those markers are detected from the drawn signal, never from the drug you ordered, so they can be wrong in exactly the places a monitor would be wrong: muscle read as fast activity, a waxing alpha read as a spindle, a hand-muted band simply missing. The quiz setting hides each label until you click it, which is a better use of them than reading the answers.' },
      { note: 'One of those markers was wrong for a different reason, and it is worth knowing what the fix was. The **Bursts** marker used to appear on an awake trace, because a rejected epoch and a suppressed epoch reached the detectors as the same flag, and a blink is a large enough transient to get an epoch rejected. A blink and a flat line are opposites, so anything that treats them alike will label one as the other. White columns on the spectrogram are rejected epochs; black columns are suppression.' },
    ],
  },
  {
    id: 'bands',
    title: 'Bands, and how waves add up',
    blocks: [
      { p: 'The lower half of the Simulator tab shows one trace per band and their sum, which is exactly what the monitor is drawing. The rows add up to the trace, so anything you do to a row shows up in the sum, in the spectrum and in the index.' },
      {
        table: {
          head: ['Band', 'Here', 'Clinically'],
          rows: [
            ['Slow', '0.1 to 1 Hz', 'Split out from delta because under anaesthesia the two do not behave alike'],
            ['Delta', '1 to 4 Hz', 'Usually quoted as 0.5 to 4 Hz, as on the SedLine'],
            ['Theta', '4 to 8 Hz', 'Fills the gap between the slow and alpha bands around 1 MAC of a volatile'],
            ['Alpha', '8 to 13 Hz', 'The frontal alpha of a GABAergic anaesthetic sits near 10 Hz'],
            ['Beta', '13 to 30 Hz', 'Awake and lightly sedated activity, and the disinhibition of early induction'],
            ['Gamma', '30 to 45 Hz', 'Stops below mains frequency here; frontalis muscle overlaps it on a real patient'],
          ],
        },
      },
      { sub: 'Why more delta is not suppression' },
      { p: 'This is the commonest confusion, and the simulator is built to settle it. Turn the delta and slow sliders all the way up. The trace becomes large and slow, the bottom of the spectrogram goes red, the spectral edge falls and the index drops. What does **not** happen is burst suppression: no black columns and a suppression ratio of zero.' },
      { p: 'Suppression is not a wave. It is the whole signal switching off for stretches of a second or more, so it has no frequency content to put anywhere in the spectrum. It has its own slider next to the wave controls for exactly that reason, and the black columns on the spectrogram come from the detector finding a flat trace, not from any amount of power at low frequency.' },
      { example: 'more-delta', label: 'Show me delta without suppression' },
      { example: 'suppression-gate', label: 'Show me suppression without extra delta' },
      {
        question: 'Why does the index fall when you add slow waves, if the model never tells it that anything has changed?',
        answer: 'Because the index is a ratio of fast power to slow power measured from the samples. Adding slow power lowers the ratio, so the curve moves, exactly as it would on a patient whose slow waves had increased. Nothing had to be told.',
      },
      {
        question: 'If you mute the alpha row, the index rises. Is that the monitor being broken?',
        answer: 'No, it is the monitor describing what is actually in front of it. A signal with no alpha and no change in fast power looks lighter by the ratio the index is built on. A real monitor behaves the same way when a filter, a montage or a drug removes a band.',
      },
    ],
  },
  {
    id: 'alpha-timing',
    title: 'Crest or trough: what the spectrum cannot show',
    blocks: [
      { p: 'A spectrum says how much alpha there is, not when it comes. Alpha can be largest on the crests of the slow wave, called **peak-max**, or in its troughs, called **trough-max**. The two give the same spectrum and the same spectrogram, so the trace is the only place to see the difference.' },
      { p: 'In 10 volunteers given propofol slowly, alpha was largest on the crests during profound unconsciousness and in the troughs on the way in and out, and the trough pattern predicted recovery of consciousness (Purdon 2013). So the pattern is about **depth**.' },
      { p: 'It is not a test for a vulnerable brain. In 35 older patients, the 12 with low cognitive scores had a *stronger* crest pattern at the same age-adjusted MAC (Gutiérrez 2021). The authors suggest those patients were relatively overdosed: the same dose took them deeper. So a vulnerable brain may show a stronger peak-max because it is too deep, not because the pattern marks vulnerability. It is one small retrospective study.' },
      { p: 'To try it, choose Surgical depth, press Keep this curve to compare, and set **Alpha largest on** to Crests, then Troughs. The spectrum stays on the dashed line, apart from its usual wobble. Then press Skip 1 min and open the Close-up.' },
      { note: 'Which way up is a crest depends on the reference electrode and on how a monitor draws polarity, so do not carry the rule to a real screen without checking both. The strength of the pattern here is a setting, chosen to be visible.' },
    ],
  },
  {
    id: 'states',
    title: 'From awake to emergence',
    blocks: [
      { p: 'The preset states are hand-built pictures of the five points residents are asked to recognise. They are reached gradually, over the same sort of time a patient takes, or at once with "Jump to it". Picking a state resets the wave sliders and switches every band back on, so a state always shows itself honestly.' },
      {
        table: {
          head: ['State', 'What to look for', 'Index here'],
          rows: [
            ['Awake', 'Small, fast, beta and gamma present, blinks and muscle marking the spectrogram', 'Above 80'],
            ['Induction', 'Beta rises first, then large slow waves arrive and an alpha band forms, about 3 min', 'Falls from the eighties into the thirties'],
            ['Surgical depth', 'Alpha near 10 Hz riding on slow delta, with a cool gap between them', 'Twenties to forties'],
            ['Burst suppression', 'Bursts separated by flat stretches, black columns, SR climbing over the next minute', 'Scaled down by the suppression ratio'],
            ['Emergence', 'Slow power falls, alpha drifts faster and fades into beta, muscle returns, about 4 min', 'Climbs back towards the awake range'],
          ],
        },
      },
      { p: 'The early beta rise at induction is worth watching for. It is disinhibition, not light anaesthesia, and it is the one moment where a rising index and a deepening patient go together.' },
      { note: 'Emergence here is a reversal of the preset path, and its last step *is* the awake parameter set. So if you let emergence finish and then press Awake, nothing moves, because there is nowhere to move to. In a case built from drugs, emergence is not a state at all: it is what happens when you turn the vaporiser off, which is the right way round.' },
      { example: 'emergence', label: 'Show me emergence' },
    ],
  },
  {
    id: 'suppression',
    title: 'Burst suppression',
    blocks: [
      { p: 'Burst suppression is alternating high-voltage bursts and near-silence. It is a deeper state than unconsciousness needs, and on this screen it shows three ways at once: flat stretches in the trace, black columns on the spectrogram, and a suppression ratio above zero.' },
      { p: 'What produces it is worth memorising as a list, because the exceptions are the teaching point. Propofol, the volatiles, barbiturates and etomidate do, more readily with age, along with hypothermia and low cerebral blood flow. Benzodiazepines, nitrous oxide, opioids, ketamine and dexmedetomidine do not, at any clinical dose. The model enforces that: no dose of ketamine, dexmedetomidine, an opioid or nitrous oxide in this simulator can produce a flat trace, and ketamine will partly relieve suppression that a hypnotic has caused.' },
      { p: 'In the simulator, suppression gates the whole signal off and on in episodes, whose mean lengths are set by a target fraction of time suppressed, and that fraction comes from how far the GABAergic effect-site exposure sits above a threshold. The threshold falls with age and with the sensitivity setting, which is why the same dose suppresses an old brain and not a young one.' },
      { sub: 'Where the model does not match the literature' },
      { p: 'Morisson 2026, the one paper here that was read in full and that measured this directly, found post-induction suppression after an ordinary 1 to 1.5 mg/kg propofol induction in 61 of 239 patients over 70, and found it **shallow and brief**: a median of 48 s with SR above zero, interquartile range 0 to 104 s, mean SR 2.1%. After recalibration this simulator gets the depth about right but the duration wrong: suppression after an induction bolus lasts **a couple of minutes**, measured at 166 s in the run the parameter notes record and 122 s on another seed, against their median of 48 s. That is above their third quartile, although inside the range their maxima imply.' },
      { p: 'The reason is structural rather than a tuning error. A one-compartment effect site with a redistribution phase gives a rounded peak, so exposure sits just over the threshold for as long as the bolus is near its peak, and nothing in the model makes that tip sharper. Adding redistribution brought it down from five minutes; the rest would need a different kinetic model.' },
      { example: 'elderly-sensitive-induction', label: 'Show me a 75-year-old induction' },
      {
        question: 'A quarter of the patients over 70 in that study suppressed on the same weight-based dose as everyone else. Was it the older quarter?',
        answer: 'No. Median age was 75 in the suppressors and 76 in the others, p = 0.585. Above 70, age stops discriminating and the variation is between patients, which is what the sensitivity checkbox in the case panel stands for. Across the whole lifespan age is still the stronger axis, and in this model it dominates by a wide margin.',
      },
    ],
  },
  {
    id: 'drugs',
    title: 'Drug signatures',
    blocks: [
      { p: 'Each drug has an effect-site model and a table of decibel changes per band, applied at a reference exposure. The patterns below are what you are meant to recognise. The provenance of every number is in [docs/pharmacodynamics.md](' + PHARM + '), and it is not flattering: **of the 60 parameters that set a band\'s response to a drug, 18 are measured, 9 are expert opinion and 33 are assumptions.** Six of those nine are the single set of zeros shared by all five neuromuscular blocking drugs, which is the one part of the table nobody needs to argue about. Over the whole parameter file, including kinetics, age, sensitivity and events, it is 27 measured, 27 opinion and 127 assumption. In other words a minority of this model is measured, held in place by a few anchors from papers.' },
      { sub: 'Propofol and the volatiles' },
      { p: 'A frontal alpha near 10 Hz on top of large slow waves, and burst suppression if you keep going. Propofol\'s alpha peak at 10.3 Hz and sevoflurane\'s at 9.2 Hz are measured, from a 30-patient comparison read in full. So is sevoflurane\'s extra theta, which is the filling-in between the two bands that you see around 1 MAC. The relative sizes of the slow and alpha bands are measured for propofol; most of the other band values, and all of the bandwidths, are assumptions. Isoflurane and desflurane are treated as sevoflurane with a different wash-in speed, which is defensible for the pattern and not for the detail.' },
      { sub: 'Ketamine' },
      { p: 'Beta and gamma activity, no frontal alpha, no suppression ever, and **an index that reads high in a patient who is unconscious**. The band figures here are the best-sourced in the model: slow and delta +3.9 dB, theta +5.4 dB, beta −5.7 dB, gamma +1.8 dB against an awake baseline, all measured in a 12-patient study read in full. With ketamine as the anaesthetic, this simulator measures an index in the middle seventies against 50 for a propofol infusion and the high thirties for a volatile, with the model calling every one of those patients unconscious. That gap used to be wider, about 86 against 36. It narrowed when the index gained its muscle term, because ketamine is now held a little by the same ceiling that catches a paralysed patient; see the paralysis section.' },
      { example: 'ketamine-reads-high', label: 'Show me ketamine as the anaesthetic' },
      { example: 'propofol-for-comparison', label: 'Show me propofol at the same depth' },
      { note: '**The adjunct dose used to behave backwards here, and no longer does.** Giving ketamine on top of a steady volatile once *lowered* the simulated index, from about 52 to 37 at 2.6% sevoflurane, where a real processed index usually rises. The band figures above were not the problem. They are measured in a patient given ketamine alone, against an awake baseline, and the model was subtracting the beta figure from a volatile\'s already-reduced beta, which is the opposite of what the same study found when ketamine was added to a volatile: 13 to 40 Hz activity appeared. Ketamine now attenuates the anaesthetic\'s whole signature rather than its slow, theta and alpha alone, so the fast activity comes back as well. The same case now reads about 40 on the volatile alone and 60 after a 1.5 mg/kg bolus. One limit is left: only a GABAergic anaesthetic is attenuated this way, so on top of dexmedetomidine the number still barely moves.' },
      { note: 'Ketamine\'s gamma is only about 2 dB above awake. What makes it striking on a spectrogram is not that gamma is high in absolute terms, but that it is high *compared with* propofol or a volatile, where gamma is far down. The transient gamma burst pattern in the first minutes after a bolus is larger than this and alternates roughly once a second; the simulator does not reproduce it, which is a real gap.' },
      { sub: 'Dexmedetomidine' },
      { p: 'Spindles on a slow background, like non-REM sleep, and **an index that reads low** in a patient who is more rousable than that number suggests. The spindle frequency near 13 Hz and the fraction of time spent spindling are measured; the sleep-like reading comes from a 10-volunteer pilot, abstract only, that found it promotes stage N3.' },
      { note: 'The spindle *amplitude* is an assumption, and knowingly so. Taken literally, the two figures in the source papers put the dexmedetomidine spindle about 12 dB below propofol\'s alpha, which in this model would put it below the awake alpha and leave no visible hump at all. That contradicts every published dexmedetomidine spectrogram. The figures are not strictly comparable, since the dexmedetomidine subjects were sedated rather than at an anaesthetic depth, so the model follows the spectrograms: a clear hump, distinctly smaller than propofol\'s alpha. Only the frequency is tagged measured.' },
      { p: 'The kinetics are worth a word. With a 100 min effect-site half-life, an unloaded infusion takes over eight hours to reach its own steady state, so every infusion in this simulator comes with the loading dose that brings the effect site to the infusion\'s plateau in about ten to fifteen minutes, which is how these infusions are actually started. Ordering the 1 µg/kg load as well, which the panel gives as ten minute-by-minute steps, runs deeper than the plateau, on purpose, as it does in a real patient.' },
      { example: 'dexmed-spindles', label: 'Show me dexmedetomidine spindles' },
      { sub: 'Opioids' },
      { p: 'High-voltage slow delta at high dose, no alpha of their own, and no burst suppression at any dose. The important point is that **an opioid has two scales**. Antinociception is close to full at the ordinary doses you give, while the slow-delta EEG signature needs something like fifteen times that: the classic description comes from fentanyl 30 to 70 µg/kg in cardiac patients. So an ordinary fentanyl or remifentanil bolus in this simulator blunts a noxious stimulus and barely moves a band, which is the clinical picture. Modelling both actions on one scale was a bug in an earlier version, and it made an ordinary remifentanil bolus look like a cardiac induction dose.' },
      { p: 'Both opioids share the same high-dose band table, on the assumption that what is published is a class effect of mu agonism and that the two are roughly equipotent per microgram. That equipotency is an assumption, not a measurement.' },
      { sub: 'Nitrous oxide' },
      { p: 'Treated as near-silent on the frontal bands: no alpha, no suppression, and no change to the EEG of a co-administered opioid, which is what the one study here that looked found. Every band value for it is an assumption.' },
      {
        question: 'A patient anaesthetised with ketamine has an index of 86. Is the anaesthetic too light?',
        answer: 'Not necessarily, and the spectrogram is what tells you. Ketamine leaves power in beta and gamma, which is exactly what the index weighs as wakefulness, and it produces no frontal alpha for the index to read as depth. Read the pattern, and treat the number as unreliable for as long as ketamine is on board.',
      },
    ],
  },
  {
    id: 'age',
    title: 'Age, MAC and surgical stimulation',
    blocks: [
      { p: 'Age is the variable that changes a case most, and the one most often left out of teaching. Move the age slider in the case panel with a drug running, and four things move together.' },
      {
        list: [
          '**Power falls, and alpha falls faster.** Patients aged 70 to 90 show oscillations two to three times smaller in amplitude than patients aged 18 to 38 under both propofol and sevoflurane, with alpha hit hardest. That two-and-a-half-fold figure is measured, from a 155-patient study, abstract only. The per-year rate used here is fitted to it and is an assumption.',
          '**The alpha peak slows.** Measured in direction, assumed in size: 0.019 Hz per year here.',
          '**Suppression comes more easily.** The threshold falls with age, landing near 1.0 age-adjusted MAC at 90, which is about where a 38,000-patient study found elderly patients suppressing. Direction and linearity are measured; the coefficient is not.',
          '**The same milligram per kilogram goes deeper.** This is the axis the model originally lacked. Its anchor is dosing practice rather than a measured potency ratio: roughly 2 to 2.5 mg/kg of propofol in a young adult against 1 to 1.5 mg/kg over 70, a factor of about 1.7 for the same effect.',
        ],
      },
      { sub: 'The alpha band an older patient does not have' },
      { p: 'This is the finding residents meet first, usually as a pair of spectrograms: the young patient has a thick red alpha stripe and the older one appears to have none. The simulator reproduces it. Dial sevoflurane to the same age-adjusted MAC at 30 and at 90, which is 2.2% and about 1.5% of end-tidal gas, and the measured alpha power over 8 to 13 Hz falls by about 15 dB, a thirty-fold loss, while delta falls by 9 dB and the alpha peak slows from 9.5 to 8.2 Hz. Propofol does the same once the infusion is scaled so that the effect-site exposure matches.' },
      { example: 'young-alpha', label: 'Show me a 30-year-old at 1 MAC' },
      { example: 'elderly-alpha', label: 'Show me a 90-year-old at the same MAC' },
      { p: 'Look at the two spectrograms and then at one thing more. The young band is red and the old one reads as nothing much at all, but **the old one has not gone, it has gone green**: on the default colour scale its peak still sits around the middle of the palette, roughly where the eye stops calling it a band. Open Settings and drop the spectrogram\'s lower dB limit from −15 to −5 and it really does disappear, while the 30-year-old keeps a hot stripe. Nothing about either patient changed.' },
      { note: 'That is worth a minute of anyone\'s teaching time. Whether an elderly patient "has no alpha" is partly a statement about the display, because the absent band is a dim band on a scale that starts above it. Two monitors with different colour scales can disagree about the same patient. The honest version of the finding is the measured one: alpha falls far faster than the rest of the spectrum with age, and far enough to fall off most colour scales.' },
      { p: 'Because power falls with age while the index is a ratio, **a processed index tends to overestimate depth in an older patient**. That is the practical reason to read the raw EEG and the spectrogram in exactly the group where people are most tempted to trust the number.' },
      { sub: 'MAC' },
      { p: 'A dialled end-tidal percentage is not a depth. The case panel shows the age-adjusted MAC of whatever is running, falling about 6% per decade from an age-40 reference, so the same 1.8% of sevoflurane is a different anaesthetic at 40 and at 85. The MAC-40 values and that decay rate are conventional clinical values rather than numbers checked against a paper here, and the paper that was read in full uses a slightly different constant, differing by under 4% in MAC even at age 90.' },
      { sub: 'Surgical stimulation' },
      { p: 'Laryngoscopy, intubation, incision, retraction, closure and extubation each add a noxious stimulus that decays over 45 s to 4 min. A stimulus raises beta and gamma, costs alpha, raises the EMG and can bring bursts back for a while, and an opioid blunts it. There is no trial giving band amplitudes before and after skin incision at a fixed depth, so **every number in that table is opinion or assumption**. The one quantitative anchor is that arousal episodes measured by a different monitor\'s own marker become more frequent and longer with age, in a 14,770-patient series, abstract only. Arousal is real, measurable and age-related; its size in microvolts is not sourced here.' },
      { p: 'EMG deserves its own warning. Frontalis muscle sits on top of the gamma band, so a grimacing patient can raise every fast-power number on the screen without anything happening in the cortex. The pattern markers in this simulator check 50 to 110 Hz before calling anything fast activity, for that reason.' },
    ],
  },
  {
    id: 'misleading',
    title: 'When the index misleads',
    blocks: [
      { p: 'Each of these can be produced here in under a minute, which is the point of having it.' },
      {
        table: {
          head: ['Situation', 'The index does', 'Because'],
          rows: [
            ['Ketamine as the anaesthetic', 'Reads high in an unconscious patient', 'Beta and gamma power is what the ratio reads as wakefulness'],
            ['Dexmedetomidine on board', 'Reads low in a rousable patient', 'Spindles and slow waves look like a deep GABAergic state to a spectral measure'],
            ['An older patient', 'Overestimates depth', 'Power falls with age, alpha most, and the index is built on power ratios'],
            ['Frontalis muscle, or a light patient grimacing', 'Reads high, or jumps about', 'Muscle overlaps the fast band the index weighs'],
            ['A paralysed patient who is awake', 'Reads in the range that is taken for anaesthesia', 'The monitor needs muscle to call anyone awake, and a blocking drug removes it without touching the brain'],
            ['Blinks on an awake trace', 'Inflates measured delta, and marks the spectrogram white', 'A blink is a large low-frequency transient; the small ones survive artifact rejection and the large ones get the epoch thrown away'],
            ['Burst suppression', 'Any number it gives is about the bursts', 'A flat stretch has no frequency content, so the index is held and scaled by the suppression ratio'],
            ['A band switched off by hand', 'Moves, and is not wrong to', 'It is measuring the signal in front of it, which is what a filter or a montage change does too'],
          ],
        },
      },
      { p: 'The general form of all of it: an index is a summary of the spectrum, so anything that changes the spectrum without changing consciousness, or changes consciousness without changing the spectrum the way the formula expects, will fool it. The spectrogram shows you which of the two happened.' },
      { note: 'Index-guided anaesthesia did not reduce postoperative delirium in the ENGAGES trials. That claim comes from a teaching reference rather than from either trial report, neither of which was read for this project, so check it before you repeat it in a talk. It is one more reason to use these numbers as a window onto the EEG rather than as a target in themselves.' },
    ],
  },
  {
    id: 'paralysis',
    title: 'Paralysis, muscle, and the number',
    blocks: [
      { p: 'A neuromuscular blocking drug does not touch the cortex. Rocuronium, vecuronium, cisatracurium and suxamethonium are quaternary ammonium compounds that do not cross the blood-brain barrier in any meaningful amount, and every band in this simulator is set to zero change for all four. What they change is the recording, and through the recording the number.' },
      { sub: 'What leaves the signal' },
      {
        list: [
          '**Frontalis muscle.** The electrodes sit on the forehead, over muscle. Muscle activity is broadband and reaches well down into the frequencies the index weighs, so a paralysed recording loses power that was never brain in the first place.',
          '**Blinks.** The eyes stop moving, so the large low-frequency transients disappear, the white rejected columns stop appearing on the spectrogram, and measured delta falls.',
          '**Nothing else.** The alpha, the slow waves and the beta of an awake cortex are all still there, and on a paralysed recording they stand out more clearly than before, because the background they sat on has gone.',
        ],
      },
      { sub: 'What the number does' },
      { p: 'Four devices have been tested this way, three of them on one set of recordings, and every one of them needs muscle in order to report an awake patient as awake. In ten fully conscious volunteers given suxamethonium or rocuronium, BIS fell in two stages, an immediate step to about 80 and then, several minutes later, a sharp drop, reaching lowest values of 44 and 47 on the two monitor versions; in some subjects it stayed below 60 for several minutes, and none recovered until movement returned. Read 44 and 47 as nadirs rather than as a level it sat at. The same recordings replayed to a GE Entropy monitor gave State Entropy below 60 in eight of nine rocuronium trials, and to a Conox gave qCON below 60 in fifteen of nineteen. Adding muscle activity back onto an anaesthetised EEG pushes the indices up again, so the dependence runs both ways.' },
      { p: 'Read that with its other half, or you will teach the wrong rule. What decides whether a blocking drug moves the number is how much muscle was in the recording before it was given, not the block. Thirty patients held at a propofol and remifentanil plane of BIS about 40 were given mivacurium to a train-of-four of zero: apart from a transient at onset, neither BIS version changed through complete block or through every stage of recovery, sitting at 44 to 45 and 40 to 41 throughout. The same was found in volunteers under propofol with no surgical stimulus. In sedated intensive care patients it went both ways in one study, falling in the lighter patients who had measurable muscle and not changing in the thirteen deep ones who had almost none. A patient deep enough to have no frontalis activity left has nothing for the drug to take away.' },
      { p: 'Why it happens is no mystery once you see where the devices look for muscle: BIS calls 70 to 110 Hz muscle, the A-Line 65 to 85, and the entropy monitor 32 to 47, which is inside the very band its own fast-versus-slow calculation rewards. An index built on a frequency ratio from the forehead counts some muscle as brain by construction, and a blocking drug takes it away. This simulator reproduces that deliberately. The index here carries a muscle term: with no detectable muscle it cannot read above 47 however fast the EEG is, and the limit relaxes as muscle returns. That is why an awake volunteer given rocuronium falls from about 92 to 47 over two to three minutes in the case below, and why reversing the block brings the number back.' },
      { example: 'awake-paralysis', label: 'Paralyse an awake volunteer' },
      { example: 'awake-paralysis-reversed', label: 'The same volunteer, reversed' },
      { example: 'sevoflurane-for-comparison', label: 'An anaesthetised patient, for comparison' },
      {
        question: 'Load the paralysed volunteer and the anaesthetised patient in turn. What on the screen separates them?',
        answer: 'The spectrogram does not, which is the finding the editorial behind this section is built on: its figure 1 puts a paralysed conscious volunteer beside a patient under 2% sevoflurane and they look alike, partly because the two panels use different colour scales. What separates them here is the amplitude of the slow activity and the absence of a distinct alpha peak in the volunteer, both of which you have to go looking for, and neither of which is on the display by default. The index separates them hardly at all: 47 against the high thirties.',
      },
      {
        question: 'Is the alpha-delta pattern enough to say someone is unconscious?',
        answer: 'No, and the error is logical before it is statistical. That the pattern usually appears around loss of responsiveness does not make its presence proof of unconsciousness. Volitional responses to command have been recorded in patients showing a quantitatively defined frontal alpha-delta pattern, and the same pattern was present minutes later when the same patient did not respond. There is also no validated warning sign that a falling dose is approaching the point of awareness, so reducing the hypnotic while the pattern persists has nothing to stop against.',
      },
      {
        question: 'Why does ketamine not fall into the same trap here?',
        answer: 'In this simulator, because ketamine holds muscle tone up rather than removing it, so the muscle term is satisfied and the index stays high. Treat that as a modelling device rather than a measurement. One study has given ketamine, rocuronium, both or neither to the same anaesthetised patients, and on the entropy monitor it is decisive: rocuronium could not dampen the rise in response and state entropy that ketamine produced, so that effect is cortical and survives paralysis. On BIS the same study could not separate the two mechanisms, and what it does show cuts slightly the other way, because ketamine raised BIS less when rocuronium was given with it, for the first eight minutes only. Paralyse a ketamine patient here and the index falls to 47 regardless, which is a known failure and is listed as one.',
      },
      { note: 'No one has published this test on a SedLine, which is the device this screen imitates, and that gap is the one thing a SedLine simulator cannot cover. It is wider than it looks: the second monitor\'s map between the two indices is anchored on a study whose PSI came from the device the SedLine replaced, so neither this failure nor its translation to that panel has been measured on a SedLine. The evidence is from BIS, Entropy and Conox; applying it to PSi is extrapolation, and the index here is not PSi in any case. What is safe to teach is the mechanism, which is common to any index built on a frequency ratio from forehead electrodes.' },
      { note: 'The blocking drugs are in the case panel with their ordinary intubating doses, and sugammadex with the 4 mg/kg deep-block dose. Sugammadex reverses rocuronium and vecuronium only; give it after suxamethonium or cisatracurium and nothing happens, which is worth showing once.' },
    ],
  },
  {
    id: 'two-monitors',
    title: 'Two monitors, one brain',
    blocks: [
      { p: 'Press **Show a BIS monitor** at the foot of the screen and a second, smaller monitor appears under the first, carrying a BIS-style number with its own 40 to 60 target band. Watch the two together through an induction and the lesson arrives on its own: the numbers disagree, the shapes do not.' },
      { p: 'Three studies put both sensors on the same foreheads. Under propofol, sevoflurane and remimazolam the two indices correlate strongly, predict depth equally well, and are still not interchangeable. The most useful of them, for a simulator, fitted each index to one estimated effect-site concentration in the same 17 patients, which means the concentration can be eliminated and one index mapped onto the other. That map is what drives this panel.' },
      {
        list: [
          '**BIS reads higher through the clinical range.** About 10 points higher on average over a whole case, and the gap here is 16 points where the simulated index reads 40. Most of that is the target bands: 40 to 60 against 25 to 50. A resident who learns one band and reads the other monitor will chase a number that was never wrong.',
          '**BIS does not go as low.** At the highest concentrations studied, PSI settled near 0 to 2 and BIS near 5 to 9. In this simulator BIS still reaches 0 on a genuinely flat trace, because an isoelectric EEG reads 0 on both, but it lags the index down into suppression.',
          '**BIS moves first in a patient, but not here.** Its fitted effect-site rate constant was faster, 0.131 against 0.103 per minute, so in a real pair BIS reaches a new level about two minutes sooner. This panel does not reproduce that, and the omission is deliberate: the simulated index wobbles by a point or two from epoch to epoch, and a two-minute lead turns that wobble into a sawtooth larger than the lead itself, while a window long enough to smooth it is longer than the whole transition. Emergence here takes the index from 37 to 70 in about 50 seconds, which is faster than any real one.',
          '**And muscle can take BIS away altogether.** This is the one failure worth knowing by name, because it was measured on BIS itself. Give a neuromuscular blocker to a fully awake volunteer and BIS falls: in ten volunteers on two current monitors it dropped to about 80 at once and then, several minutes later, fell sharply, reaching 44 and 47 at its lowest, with some subjects spending minutes below 60. They were fully awake throughout and said so by hand, through a forearm kept clear of the block by a tourniquet. It recovered only as movement returned. Nobody has published the same experiment on a SedLine, so what PSi does in a paralysed awake patient is unknown, and this simulator cannot tell you.',
          '**Muscle lifts BIS more.** BIS weights higher frequencies and has less artifact rejection in front of it, so frontalis activity pushes it up. The measured effect is smaller than its reputation: a few points, largest at intubation and emergence. Note the word *more*: what this panel adds is the difference between the two devices, not the whole effect of muscle on a depth index, which is a larger and separate problem.',
        ],
      },
      { p: 'The spread matters more than the average. Across 994 simultaneous pairs the difference ran from −8 to +30 points, so a single BIS reading cannot be converted into a single PSi reading, in either direction, and nor can this panel. It is here to show that two reasonable algorithms looking at one brain return two different numbers, which is the argument for reading the spectrogram.' },
      { note: 'This is not Aspect\'s BIS algorithm, and the index it starts from is not Masimo\'s PSi. Both are proprietary, and neither has been reimplemented here. Only the published *relation* between the two indices has been used, so the panel inherits every error in the simulated index and adds its own. The straight line fitted to 994 pairs is carried in the code as a cross-check and the two mappings agree to within 12 points across the range, which is inside the measured limits of agreement and not a validation. Three more things the source study fixes and this panel cannot: its PSI came from a Hospira PSA 4000, the device the SedLine replaced; its patients all had oral midazolam before induction, so it is propofol on a benzodiazepine premed; and nobody in it was over 65, with a mean age of 36. Run a 90-year-old here and the second panel is extrapolating past every patient it was built from.' },
    ],
  },
  {
    id: 'cases',
    title: 'Worked cases',
    blocks: [
      { p: 'Each of these loads into the Simulator tab, already under way. Look at the spectrogram before you look at the index, and answer the question before you open it.' },
      { sub: 'A 90-year-old on sevoflurane, ketamine and dexmedetomidine' },
      { p: 'This is the case the whole drug model was built for, and the one to be most careful with. A 90-year-old is maintained at 1.4% sevoflurane, which the panel shows as 0.93 age-adjusted MAC at that age and would be 0.68 MAC at 40, with a ketamine adjunct and a dexmedetomidine infusion running. Three signatures sit on top of each other: slow waves and alpha from the volatile, beta and gamma from the ketamine, spindles from the dexmedetomidine, on a baseline whose power is already two to three times down for age.' },
      { example: 'ninety-year-old', label: 'Load the 90-year-old case' },
      {
        question: 'Which way does the index move, and why can you not predict it from the drugs alone?',
        answer: 'In an aged brain with little power left in any band, the answer is decided by whichever band the index happens to weigh, and here it lands near 19: the dexmedetomidine dominates. Clinically the ketamine would be expected to pull harder the other way than it does here, and the reason is a limit of the model rather than a result: ketamine relieves a volatile\'s pattern in this simulator but not a dexmedetomidine spindle, because nobody has measured that pair. Either way the lesson holds: you can see three signatures in the spectrogram even when the single number is uninterpretable.',
      },
      {
        question: 'What should make you distrust this particular case most?',
        answer: 'That nobody has measured it. The three signatures are each separately sourced, but combining them is done by adding decibels of power, which is a modelling convenience with no evidence behind it. There is nothing published here on dexmedetomidine with a volatile, ketamine with dexmedetomidine, or all three together. Teach it as "here is what three signatures would look like if they simply added", not as a recording.',
      },
      { sub: 'An ordinary induction in a 75-year-old' },
      { p: 'Propofol 1.3 mg/kg in a 75-year-old, with the sensitivity checkbox on to make this one of the quarter of patients in Morisson 2026 who suppressed on that dose. Watch the lowest index and the suppression ratio, then clear the sensitivity box and give the same dose again.' },
      { example: 'elderly-sensitive-induction', label: 'Load the induction case' },
      {
        question: 'The same weight-based dose in two patients of the same age gives a lowest index around 40 and 34 here, against 42 and 34 in the paper. Does matching those numbers make the model right?',
        answer: 'Only in that one respect, and it was calibrated to match them, so it is not independent evidence. The duration still does not match: a couple of minutes of suppression here against a median of 48 s. There is one partly independent check. The 90-year-old case below measures a mean index of 47.5 over its maintenance window, against the 46.2 and 47.0 that the same paper measured at 1.00 and 1.04 age-adjusted MAC in the same age group, and nothing was tuned to that. Read it carefully, though: that window carries about 8% suppression and residual propofol and fentanyl, and this simulator on sevoflurane alone at the same age-adjusted MAC reads nearer 58.',
      },
      { sub: 'Ketamine as the anaesthetic, beside propofol' },
      { p: 'The same 50-year-old, anaesthetised twice: once with a ketamine bolus and infusion, once with propofol. The model calls both unconscious. Load them in turn and compare the spectrogram and the index.' },
      { example: 'ketamine-reads-high', label: 'Load the ketamine case' },
      { example: 'propofol-for-comparison', label: 'Load the propofol case' },
      {
        question: 'Why is this comparison the best-sourced version of the ketamine point?',
        answer: 'Because it is the case the source paper actually studied: ketamine as the anaesthetic, against an awake baseline, in twelve patients. Ketamine keeps fast power and makes no alpha, so a spectral index reads it as light. The adjunct dose on top of a volatile now moves the right way too, but it rests on a direction from a nine-patient retrospective arm and on a coefficient nobody measured, so teach this comparison first and the adjunct case as the softer claim.',
      },
      { sub: 'Dexmedetomidine spindles beside a propofol alpha' },
      { p: 'A dexmedetomidine load and infusion, with nothing else on board. Compare the hump in the spectrum against the surgical-depth preset: the frequencies differ by a few hertz, which is not reliably readable on a spectrogram. What separates them is that spindles come and go in bursts a few seconds apart while a propofol alpha runs continuously, and that is what the simulator\'s own spindle detector measures.' },
      { example: 'dexmed-spindles', label: 'Load the dexmedetomidine case' },
    ],
  },
  {
    id: 'mismatches',
    title: 'Where this model is known to be wrong',
    blocks: [
      { p: 'Kept here deliberately, because a teaching model that hides its failures teaches the wrong lesson.' },
      {
        list: [
          '**Suppression lasts too long.** A couple of minutes after an induction bolus, 166 s in the recorded run, against a measured median of 48 s. Structural, and described under burst suppression above.',
          '**The dexmedetomidine spindle is deliberately drawn too big.** The source figures imply a spindle about 12 dB below propofol alpha, which would be invisible on both the trace and the spectrogram, so the amplitude here follows the published spectrograms instead and is an exaggeration of roughly that size. What is faithful to the paper is the frequency and the waxing and waning rhythm, which is what tells a spindle from a steady alpha; the height is not. Discussed under drug signatures.',
          '**Alpha does not follow the slow wave by itself.** In volunteers given propofol the size of the alpha tracks the slow wave, and where it is largest changes with depth. No drug or state here does that: only the switch in the wave panel does, at a strength set by hand.',
          '**Combined drugs are added in log power.** A convenience with no evidence behind it, and the three-drug case rests entirely on it.',
          '**An adjunct ketamine dose moves the index the right way only against a GABAergic anaesthetic.** On top of a volatile or propofol it now raises the index, as it should. On top of dexmedetomidine it barely moves, because the attenuation applies to the GABAergic pattern alone and nobody has measured that pair.',
          '**The transient ketamine gamma burst pattern is missing.** The simulator jumps straight to the steadier beta and gamma picture that follows it.',
          '**The awake end of an elderly case is the least defensible part.** The age amplitude factor was measured under anaesthesia and is applied to the awake trace as well.',
          '**The awake alpha peak reads about 9.5 Hz at 76, where the one paper measured 8.47 Hz.** Their montage is prefrontal and frontal, where a fitted alpha peak reads low, so their figure is treated as a lower bound and ours as unverified above 70 rather than chased.',
          '**Absolute amplitude is not anchored.** Almost every source reports power in decibels against its own baseline. One paper prints absolute awake band power, and its total is in the same range as ours, but 64% of its total sits in delta where ours has beta largest, probably because a frontal montage with eyes closed collects ocular drift. The scale was not retuned from it.',
          '**The muscle floor under ketamine gets a defensible answer by an undefended route.** Ketamine preserving muscle tone is standard pharmacology, but the floor\'s size was chosen to keep the ketamine cases reading as they did before the muscle term existed, not measured. The one study that separates the mechanisms, Vereecke 2006, settles it for the entropy monitor and not for BIS: rocuronium could not dampen ketamine\'s rise in response and state entropy, so that effect is cortical, while on BIS the comparison ran the other way for eight minutes, ketamine raising the number less when rocuronium went with it. Here a paralysed ketamine patient falls to 47 whatever the mechanism. Separating that case from a paralysed awake volunteer needs a feature this index does not have: the two have almost the same 20 to 45 Hz power, 13.8 against 14.2 to 15.7 dB measured here.',
          '**The transient at onset is missing.** Where a blocking drug is given to a patient who is already anaesthetised, both BIS versions jumped at about one minute and settled again by two and a half, in opposite directions, one up six points and the other down six, from the same event. The authors could not explain it and neither can this model, which moves the number only through muscle and so shows nothing at all in that case. If you see a brief swing after a relaxant, it is more likely that than a change in your patient.',
          '**The shape of the fall is wrong.** Here the index holds at its awake value and then slides to the floor over about two and a half minutes, in one movement, because the model drives it from a single rising effect-site curve. What was measured was a quick partial step to about 80, a plateau of some minutes, and then a second sharp drop. That second step is the thing worth watching for at a real monitor, and this simulator does not show it. Nobody has explained the plateau either, so it was left alone rather than invented.',
          '**A light paralysed patient cannot read high here.** The muscle ceiling applies to any recording with no muscle in it, so once a patient is paralysed the index can never go above 47 however light they are. A real monitor does rise, which is part of how awareness under paralysis is sometimes caught. It is unavoidable in a model this simple: one curve cannot put an awake paralysed volunteer at 47 and a lightly anaesthetised paralysed patient at 70. Read the ceiling as "this number has stopped being able to tell you", not as a measurement.',
          '**The muscle term\'s two constants are hand-set.** The ceiling of 47 with no muscle was set from the lowest values BIS reached in awake volunteers, 44 and 47, which were nadirs and not a level it held, and the muscle level at which the ceiling stops biting was set so that an ordinary awake patient sits well clear of it. No published dose-response curve relates frontalis EMG to any index, so the shape between those two points is a guess.',
          '**Band amplitudes, state timings and the index constants are hand-set** to reproduce textbook patterns, not fitted to recordings.',
        ],
      },
    ],
  },
  {
    id: 'references',
    title: 'References',
    blocks: [
      { p: 'The full provenance table, parameter by parameter, is in [docs/pharmacodynamics.md](' + PHARM + '). Of the papers below, **three were read in full text and the rest only as abstracts**, which is noted against each. Where only an abstract was read, the direction of an effect can be trusted and its size usually cannot.' },
      {
        list: [
          'Akeju O et al. Effects of sevoflurane and propofol on frontal electroencephalogram power and coherence. *Anesthesiology* 2014;121:990-8. n = 30 each, age and sex matched. **Full text read.** Source of both alpha peak frequencies and of sevoflurane\'s extra theta. [doi](https://doi.org/10.1097/ALN.0000000000000436)',
          'Akeju O et al. A comparison of propofol- and dexmedetomidine-induced electroencephalogram dynamics using spectral and coherence analysis. *Anesthesiology* 2014;121:978-89. n = 9 dexmedetomidine and 8 propofol, volunteers aged 18-36. Abstract read. Source of the 13 Hz spindle, and of the amplitude tension described above. [doi](https://doi.org/10.1097/ALN.0000000000000419)',
          'Akeju O et al. Electroencephalogram signatures of ketamine anesthesia-induced unconsciousness. *Clin Neurophysiol* 2016;127:2414-22. n = 12, retrospective. **Full text read.** Source of every ketamine band figure. [doi](https://doi.org/10.1016/j.clinph.2016.03.005)',
          'Akeju O et al. GABAA circuit mechanisms are associated with ether anesthesia-induced unconsciousness. *Clin Neurophysiol* 2016;127:2472-81. n = 10 and 9, retrospective. Abstract read. Source for ketamine attenuating a volatile\'s slow, theta and alpha power, in direction only. [doi](https://doi.org/10.1016/j.clinph.2016.02.012)',
          'Akeju O et al. Dexmedetomidine promotes biomimetic non-rapid eye movement stage 3 sleep in humans: a pilot study. *Clin Neurophysiol* 2018;129:69-78. 10 volunteers. Abstract only. Behind treating the dexmedetomidine pattern as sleep-like. [doi](https://doi.org/10.1016/j.clinph.2017.10.005)',
          'Morisson L et al. Postinduction burst suppression and preoperative electroencephalogram markers of a vulnerable brain phenotype in elderly surgical patients. *Anesth Analg* 2026, publish ahead of print. n = 239 aged 70 and over, post hoc analysis of a randomised trial. **Full text read.** Exploratory: no power calculation, no multiplicity correction, no external validation. Source of the suppression depth, duration and prevalence figures, and of the sensitivity axis. [doi](https://doi.org/10.1213/ANE.0000000000008494)',
          'Purdon PL et al. The ageing brain: age-dependent changes in the electroencephalogram during propofol and sevoflurane general anaesthesia. *Br J Anaesth* 2015;115(Suppl 1):i46-57. n = 155 aged 18-90. Abstract only; PubMed Central serves no full text. Source of the two- to three-fold amplitude fall with age. [doi](https://doi.org/10.1093/bja/aev213)',
          'Purdon PL et al. Electroencephalogram signatures of loss and recovery of consciousness from propofol. *Proc Natl Acad Sci U S A* 2013;110:E1142-51. n = 10 volunteers. Abstract read. Source of alpha on the crests when deep and in the troughs at the transitions. [doi](https://doi.org/10.1073/pnas.1221180110)',
          'Gutiérrez RG et al. Association between lower preoperative cognition with intraoperative electroencephalographic features consistent with deep states of anesthesia in older patients. *Anesth Analg* 2021;133:205-14. n = 35, retrospective. Abstract read. Behind not teaching the crest pattern as a sign of a healthy brain. [doi](https://doi.org/10.1213/ANE.0000000000005262)',
          'Schwerin S et al. Impact of age on the occurrence of processed electroencephalographic burst suppression. *Anesth Analg* 2024;139:1027-37. n = 38,628, single centre, retrospective. Abstract read. Source for suppression arriving near 1.0 age-adjusted MAC in the elderly. [doi](https://doi.org/10.1213/ANE.0000000000007143)',
          'Olofsen E, Sleigh JW, Dahan A. The influence of remifentanil on the dynamic relationship between sevoflurane and surrogate anesthetic effect measures derived from the EEG. *Anesthesiology* 2002;96:555-64. n = 36. Abstract read. Source of the sevoflurane effect-site half-life, and of remifentanil moving the spectral edge without moving a BIS-derived measure. [doi](https://doi.org/10.1097/00000542-200203000-00009)',
          'Sebel PS et al. Effects of high-dose fentanyl anesthesia on the electroencephalogram. *Anesthesiology* 1981;55:203-11. n = 39 cardiac surgical patients, fentanyl 30-70 µg/kg. Abstract read. Source of the high-dose opioid slow delta, and of nitrous oxide not changing it. [doi](https://doi.org/10.1097/00000542-198109000-00004)',
          'Nickalls RWD, Mapleson WW. Age-related iso-MAC charts for isoflurane, sevoflurane and desflurane in man. *Br J Anaesth* 2003;91:170-4. Abstract read. Behind the age-adjusted MAC curve, whose coefficient was not checked against it. [doi](https://doi.org/10.1093/bja/aeg132)',
          'Ebensperger M et al. Impact of age on the reliability of GE Entropy module indices for guidance of maintenance of anaesthesia in adult patients. *Br J Anaesth* 2025;134:1077-87. n = 14,770 aged 18-90, retrospective. Abstract read. The one anchor for arousal becoming more frequent and longer with age. [doi](https://doi.org/10.1016/j.bja.2024.11.050)',
          'Hight DF, Kaiser HA, Sleigh JW, Avidan MS. An updated introduction to electroencephalogram-based brain monitoring during intended general anesthesia. *Can J Anaesth* 2020;67:1858-78. Review, not primary data. Abstract read. [doi](https://doi.org/10.1007/s12630-020-01820-3)',
          'Schuller PJ, Sanders RD, Hight D, Gaskell A, Sleigh JW. Sailing too close to the rocks: the electroencephalogram alpha-delta pattern does not guarantee unconsciousness under anaesthesia. *Br J Anaesth* 2026, advance access 5 December 2026. Editorial, not primary data. **Full text read.** The source of the paralysis section, and of its figure 1 comparison. [doi](https://doi.org/10.1016/j.bja.2026.10.022)',
          'Schuller PJ, Newell S, Strickland PA, Barry JJ. Response of bispectral index to neuromuscular block in awake volunteers. *Br J Anaesth* 2015;115(Suppl 1):i95-103. n = 10 conscious volunteers, isolated forearm technique, suxamethonium and rocuronium. Abstract read. Source of the two-stage fall, of the lowest values of 44 and 47, and of the ceiling used here. [doi](https://doi.org/10.1093/bja/aev072)',
          'Messner M et al. The bispectral index declines during neuromuscular block in fully awake persons. *Anesth Analg* 2003;97:488-91. n = 3 volunteers, one repeated. Abstract read. BIS fell to 33, and to 9 on the repeat, tracking facial EMG both down and up. [doi](https://doi.org/10.1213/01.ANE.0000072741.78244.C0)',
          'Schuller PJ, Pretorius JPG, Newbery KB. Response of the GE Entropy monitor to neuromuscular block in awake volunteers. *Br J Anaesth* 2023;131:882-92. The 2015 recordings replayed to an Entropy monitor. Abstract read. State Entropy below 60 in eight of nine rocuronium trials. [doi](https://doi.org/10.1016/j.bja.2023.08.013)',
          'Schuller PJ, Pretorius JPG, Newbery KB. Response of the Conox quantitative electroencephalographic monitor to neuromuscular block in awake volunteers. *Br J Anaesth* 2025;135:660-7. Same method again. Abstract read. qCON below 60 in fifteen of nineteen trials. [doi](https://doi.org/10.1016/j.bja.2025.05.023)',
          'Lichtenfeld F et al. The influence of electromyographic on electroencephalogram-based monitoring: putting the forearm on the forehead. *Anesth Analg* 2024;138:1285-94. Recorded EMG added to anaesthetised EEG and replayed to BIS, Conox and Entropy. Abstract read. Source for the dependence running both ways. [doi](https://doi.org/10.1213/ANE.0000000000006652)',
          'Gaskell AL et al. Frontal alpha-delta EEG does not preclude volitional response during anaesthesia: prospective cohort study of the isolated forearm technique. *Br J Anaesth* 2017;119:664-73. n = 90, three centres. Abstract read. Volitional responses to command in 6 of 90 patients, three of them while the EEG was alpha-delta dominant by a quantitative definition, with power spectra indistinguishable from the non-responders at those sites. [doi](https://doi.org/10.1093/bja/aex170)',
          'Vereecke HEM et al. The effects of ketamine and rocuronium on the A-Line auditory evoked potential index, Bispectral Index, and spectral entropy monitor during steady state propofol and remifentanil anaesthesia. *Anesthesiology* 2006;105:1122-34. n = 42 (41 analysed), aged 18-65, no premedication, randomised to ketamine 0.4 mg/kg then 1 mg/kg/h, rocuronium 0.9 mg/kg, both, or neither, at a propofol and remifentanil steady state with a laryngeal mask and no surgery. **Full text read.** The one study here that separates a muscle effect from a cortical one. Its limits matter: the plane was deep enough that three or four patients a group were burst suppressing and the BIS monitor flagged no muscle in anyone, the statistics were exploratory by the authors\' own account, and every number is in figures rather than text. It also gives the frequency bands each device calls muscle, 70-110 Hz for BIS, 65-85 for the A-Line and 32-47 for entropy, and notes that muscle reaches well outside them. [doi](https://doi.org/10.1097/00000542-200612000-00012)',
          'Soehle M et al. Patient state index vs bispectral index as measures of the electroencephalographic effects of propofol. *Br J Anaesth* 2010;105:172-8. n = 17, propofol to burst suppression and back, twice. **Full text read.** Source of both concentration-effect curves, and so of the whole BIS map. Three limits from its methods: the PSI came from a Hospira PSA 4000, the predecessor device to the SedLine; every patient had oral midazolam 7.5 mg as premed; and age was restricted to 18-65, mean 36. [doi](https://doi.org/10.1093/bja/aeq155)',
          'Soehle M et al. Comparison between bispectral index and patient state index as measures of the electroencephalographic effects of sevoflurane. *Anesthesiology* 2008;109:799-805. n = 22. Abstract read. Shows the same ordering under a volatile, but publishes no curve constants, so nothing here is fitted to it. [doi](https://doi.org/10.1097/ALN.0b013e3181895fd0)',
          'Shiraishi T et al. Comparison of bispectral index and patient state index during general anesthesia with remimazolam. *BMC Anesthesiol* 2025;25:566. n = 60, 994 simultaneous pairs. **Full text read.** Source of the mean difference, the limits of agreement, the awake pair and the size of the EMG effect. [doi](https://doi.org/10.1186/s12871-025-03464-6)',
          'Dahaba AA et al. The effect of different stages of neuromuscular block on the bispectral index and the bispectral index-XP under remifentanil/propofol anaesthesia. *Anesth Analg* 2004;99:781-7. n = 30, aged 18-59, mivacurium 0.15 mg/kg at a stable BIS near 40, both monitors on the same forehead, mechanomyography for the block. **Full text read.** The direct measurement behind the claim that paralysis leaves an anaesthetised patient\'s number alone, and behind the onset transient. It also reports, from the two studies it compares, that the split is about baseline muscle: those papers were not read here. [doi](https://doi.org/10.1213/01.ANE.0000132997.19872.BC)',
          'Masimo. SedLine Sedation Monitor Quick Reference Guide, PLM-10355C. The source for what each displayed number means on the device this screen imitates.',
        ],
      },
      { note: 'This project is not affiliated with Masimo, and the index here is not PSi. Qualitative patterns also follow a teaching guide written by this project\'s author; the spectrogram figures collected in it are not reproduced here, because their own sources are not shown in it.' },
    ],
  },
];

/** section ids, in order, for tests and for in-page links */
export const GUIDE_IDS = GUIDE.map((s) => s.id);
