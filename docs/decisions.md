# Decision record

The judgment calls in this simulator where the evidence did not settle the
question and we extrapolated anyway. One entry per call: what was asked, what
the options were, what the evidence was on each side, what we chose, who chose
it and when, and what would make us change it.

Scope and conventions:

- Every piece of evidence is labelled. **[published]** is a result from a paper,
  with how much of that paper was read. **[measured]** is a number measured from
  this model by driving its signal chain, not by reading its parameters.
  **[assumption]** is a modelling choice with no source. **[hand-set]** is a
  constant somebody typed in to make a picture look right, with no source and no
  fit behind it.
- Where a measurement of the model contradicted a published figure or one of our
  own assumptions, the entry says so in those words.
- Parameter-level provenance lives in `docs/pharmacodynamics.md`, which carries
  the full tables and the `measured / opinion / assumption` tag counts. This file
  is only the decisions, and links there rather than repeating them.
- Open questions and known failures are entries too, marked **OPEN** or
  **KNOWN FAILURE**, and stay in the record rather than being deleted when
  something supersedes them.
- Steve is the only person in the project; "ours" below means a decision Claude
  took inside an approved scope rather than one he ruled on himself. Those are
  marked, because they are the ones most worth a second look.

---

## D-01 Dexmedetomidine spindle amplitude: follow the spectrograms, not the dB figures

**Status** settled, with a known exaggeration · **Decided** Steve, 2026-12-26 ·
**Lives in** `src/drug-parameters.js` (dexmedetomidine alpha, `assumption`),
`docs/pharmacodynamics.md` "A tension worth knowing about", Teaching guide
known-failures list (PR 13)

**Question.** How big should the dexmedetomidine spindle be relative to propofol
alpha, when the only numbers available make it invisible?

**Evidence.**

- [published, abstract only] Akeju 2014 *Anesthesiology*, dexmedetomidine n = 9
  against propofol n = 8, aged 18–36: spindle power −10.8 ± 3.6 dB at ~13 Hz,
  against propofol frontal alpha +1.1 ± 4.5 dB at ~11 Hz. Taken literally that
  is a ~12 dB gap, and slow power −0.4 ± 3.1 dB against propofol's
  13.2 ± 2.4 dB.
- [published] The two figures are not strictly comparable: different bands,
  different depths (their dexmedetomidine subjects were sedated, the propofol
  subjects were at general-anaesthetic depth), and each is against its own
  baseline.
- [published, figures] Every dexmedetomidine spectrogram we have, including the
  ones in Steve's `eeg.docx`, shows a clear spindle hump.
- [measured] Carried literally into the model, where propofol alpha sits at
  +8 dB over awake, a 12 dB deficit puts the spindle *below* the awake alpha:
  no visible hump at all.

**Options.**

1. Take the dB figures literally. Faithful to the one quantitative source;
   produces a spectrogram that contradicts every published figure of the drug
   and teaches nothing.
2. Follow the spectrograms: a clear hump, distinctly smaller than propofol
   alpha. Teaches the pattern residents will see; the amplitude is then ours,
   not measured.
3. Model the sedation-versus-anaesthesia depth difference explicitly and let the
   amplitude fall out of it. Principled, but nobody has measured
   dexmedetomidine spindles at matched depth, so it would be an assumption
   wearing a mechanism.

**Decision.** Option 2. Spindle amplitude +6 dB, tagged `assumption`; only the
13 Hz peak frequency and the 0.85 spindle fraction are tagged `measured`. The
exaggeration is stated plainly in the Teaching guide's known-failures list
(about 12 dB against the source figures) and in the close-up panel, which says
the amplitude is an assumption rather than a measured value. Steve's words were
"maybe its ok to have large spindles as long as theres a disclaimer".

**What would change it.** A study reporting dexmedetomidine spindle power
against propofol alpha at matched anaesthetic depth, or in absolute µV. Failing
that, if teaching ever depends on spindle height rather than on its frequency
and waxing-and-waning rhythm, the honest move is to drop the height claim, not
to defend the number.

**Residual risk.** A resident could take from this that spindles are as tall as
propofol alpha. What is faithful here is the ~13 Hz frequency and the burst
rhythm of the envelope, which is also what the model's own detector keys on
(envelope variance share 0.58 on dexmedetomidine against 0.38–0.41 on the
others), not the height.

---

## D-02 The elderly alpha dropout: don't steepen the slope, change the colour scale

**Status** settled · **Decided** Steve, 2026-12-27, on a measurement that
contradicted the textbook picture · **Lives in** `src/params.js`
(`PATIENT.alphaExtraLog10PerYear`, `assumption`), `docs/pharmacodynamics.md`
"The elderly alpha dropout, measured", Teaching guide age section (PR 13)

**Question.** Textbook teaching, and Steve's own expectation, is that the
frontal alpha band is thin or absent in a 75–90-year-old at surgical depth. The
model's stripe fades but does not disappear. Steepen the age slope on alpha so
the picture matches, or leave the slope and change what is taught?

**Evidence.**

- [published, abstract and figures only] Purdon 2015 *BJA* gives the direction —
  alpha power falls with age — but no slope we could fit to. No PMC full text.
- [measured] Driving the signal chain on main at 8ac7515, seeds 1/7/13, last 50
  epochs of a 12 min run, sevoflurane dialled to 1.0 age-adjusted MAC so
  exposure is matched: alpha 20.8 / 13.6 / 9.9 / 5.9 dB at ages 30 / 60 / 75 /
  90, peak 9.52 → 8.22 Hz, delta 24.4 → 15.2 dB. So ~15 dB (about 30-fold) of
  alpha lost from 30 to 90 against ~9 dB of delta. The dropout reproduces, and
  it is specific to alpha rather than a general amplitude loss.
- [measured] Propofol at matched effect-site exposure behaves the same way
  (17.4 / 8.9 / 5.9 / 2.5 dB), so it is not a volatile artefact.
- [measured] **This is where the measurement contradicted the assumption.** On
  the spectrogram's default −15 to +20 dB window, the 90-year-old's alpha peak
  still paints at 0.54 of the palette against 0.93 at age 30. On screen 0.54
  reads as green and the eye reads green as "no band", which is why the textbook
  picture looks true. The band is still there; the display is what removes it.
  Dropping the window's lower limit from −15 to −5 dB makes the elderly band
  vanish while a 30-year-old's stays hot.
- [assumption] The two age terms are fully accounted for arithmetically:
  `ampLog10PerYear` −0.0076/yr over 60 years gives −9.1 dB on every band (the
  measured delta figure exactly), and `alphaExtraLog10PerYear` −0.0039/yr adds
  −4.6 dB on alpha alone. The first is tagged `measured`, the second
  `assumption`.

**Options.**

1. Steepen `alphaExtraLog10PerYear` until the stripe disappears on the default
   scale. Matches the textbook figure; fits an assumed slope to a picture, with
   nothing measured to aim at, and quietly makes the model's own alpha numbers
   wrong for any other use.
2. Leave the slope, teach the measured version, and use the existing dB-window
   control as the exercise: show the resident that the "absent" band is partly
   the colour scale.
3. Narrow the default dB window for everyone. Matches the textbook picture
   without touching the physiology, but changes every other spectrogram in the
   app to fix one.

**Decision.** Option 2. `alphaExtraLog10PerYear` deliberately not steepened. The
Teaching guide states the measured figures and sets dropping the lower dB limit
as an exercise, with two "Show me" buttons (30-year-old at 2.2% sevoflurane,
90-year-old at 1.4%).

**What would change it.** A paper giving elderly frontal alpha power against a
young reference at matched age-adjusted MAC, in dB or µV, which would let the
slope be fitted rather than assumed. Morisson 2026's awake band powers are the
nearest thing we have and they are preoperative, not at depth.

---

## D-03 How deep an elderly induction looks: a dead opioid table and a missing age term

**Status** settled; one component still off · **Decided** Steve approved the
full scope on a card, 2026-12-25 (PR 7) · **Lives in**
`src/pharmacodynamics.js`, `src/drug-parameters.js`
(`PATIENT.hypnoticPotencyLog10PerYear`), `docs/pharmacodynamics.md` "Age on
hypnotic potency"

**Question.** Morisson 2026's ordinary 70+ patient reaches a lowest BIS of 42
after propofol 1.3 mg/kg plus remifentanil 1 µg/kg, and a quarter of that cohort
burst-suppresses. The model straddled it badly: 63 on propofol alone, 24 with
remifentanil added. Retune the index, or find the cause?

**Evidence.**

- [published, full text read] Morisson et al, *Anesth Analg*, 2026, DOI
  10.1213/ANE.0000000000008494: post hoc secondary analysis of the POEGEA RCT
  (NCT04825847), n = 239 aged ≥ 70, both arms pooled, exploratory, no power
  calculation, no multiplicity correction, no external validation. 61/239
  (25.5%) burst-suppressed after induction at 1.31 vs 1.28 mg/kg (p = 0.414),
  lowest BIS 34 (26–41) vs 42 (38–48), p < 0.001. Age did not discriminate
  within the cohort: 75 (73–80) vs 76 (73–80), p = 0.585.
- [measured] At 75 years, propofol 1.3 mg/kg alone gave a lowest index of 66;
  remifentanil 1 µg/kg **alone** gave 69. A steady-state map of exposure to
  measured index showed the paper's BIS 42 needs ce ≈ 1.17 where 1.3 mg/kg
  peaked at 0.65.
- [measured] **A plain bug, not a tuning problem**: `pharmacodynamics.js`
  applied `DRUGS.fentanyl.bands` to every opioid, so remifentanil's own table
  was dead code and an ordinary dose got fentanyl's 30 µg/kg signature.
- [assumption] The model had age on amplitude, on alpha and on the suppression
  threshold, but nothing on hypnotic potency, so the same mg/kg read the same
  depth at 30 and at 90. The anchor for the missing factor is dosing practice,
  not a measured Ce50 ratio: 2–2.5 mg/kg young against 1–1.5 mg/kg over 70 is
  itself a factor of about 1.7.
- [published, from memory, not read here] The standard account of elderly
  propofol kinetics (smaller central volume; Schnider 1998, Schüttler and Ihmsen
  2000) says the direction is real and partly kinetic, which a single potency
  term cannot separate from pharmacodynamics.
- [assumption] The IV bolus kernel was a single exponential peaking 5.6 min
  after the dose, against a real propofol peak nearer 2 min.

**Options.**

1. Retune the index constants until the case reads 42. Fastest; hides a real bug
   and breaks every other case that currently reads right.
2. Fix the opioid table only. Necessary but not sufficient: it moves the
   combined case and leaves propofol alone reading in the sixties.
3. Fix the opioid table, add an age term on hypnotic potency, and split the IV
   bolus into redistribution and elimination phases. Most work, touches the most
   parameters, and the potency term is an assumption anchored on dosing practice.

**Decision.** Option 3, the widest scope, which is the option Steve pressed on
the card. Each opioid now uses its own table and carries both an ordinary
clinical dose and a multiple (15×) at which the slow-delta signature lives;
`hypnoticPotencyLog10PerYear` 0.0057 applies to the IV GABAergic hypnotics only
(a volatile's age correction is already in aaMAC); propofol's reference bolus
went 2.0 → 1.65 mg/kg; `SENSITIVITY.vulnerable` dropped 1.9 → 1.15 because it
had been standing in for the missing age term; and `makeIvKernels` now takes any
number of disposition phases (propofol 2.0 min / 85%, ketamine 3 min / 60%,
fentanyl 3 min / 70%, dexmedetomidine 6 min / 50%; remifentanil none, since
esterase clearance already is the fast phase).

**Result** [measured, at 75 years on a 1.3 mg/kg induction]: lowest index 39
ordinary and 34 vulnerable, against the paper's 42 (38–48) and 34 (26–41);
suppression 0.9% mean and 5.9% max against 2.1% and 2.6%. An independent check
nobody tuned for: a 90-year-old at 1.06 aaMAC sevoflurane reads a mean index
near 47 in the full integration case, against 46.2 and 47.0 measured at 1.00 and
1.04 aaMAC. That cross-check is weaker than it looks and gets its own entry: it
only holds in the full integration case, which carries about 8% suppression plus
residual propofol and fentanyl. Sevoflurane alone at that aaMAC reads nearer 58.

**Still wrong, deliberately left.** Suppression after an induction bolus lasts a
couple of minutes (166 s on the docs' seed, 122 s on seed 7) against the paper's
median 48 s (0–104). The remaining cause is that the effect site still peaks at
about 3 min rather than 2, and the model has no second redistribution phase.

**What would change it.** A measured elderly propofol Ce50 ratio would replace
the potency term's dosing-practice anchor with something fitted. A third
disposition phase, or a proper three-compartment model, would be the honest fix
for the suppression duration.

**Declined by Steve, 2026-12-25**: adopting the paper's aaMAC constants (2.03,
−0.00301 against our 2.05, −0.00269; they agree to 3.7% at age 90), and
modelling the monitor's under-reading of burst suppression (BIS SR sensitivity
75.4%, specificity 100%, kappa 0.82 against visual adjudication).
