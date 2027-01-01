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

---

## D-04 Measure the index from the signal, don't assert it, and don't retune it

**Status** settled, constants still hand-set · **Decided** Steve declined
changing the formula, 2026-12-25, and has held to that since · **Lives in**
`src/metrics.js` `simulatedIndex`

**Question.** The depth index drives everything a resident looks at. Compute it
from the generated signal, or set it from the drug model directly? And when a
case reads the wrong depth, is the formula the thing to adjust?

**Evidence.**

- [published] The PSi algorithm is proprietary. Nothing published lets anyone
  reproduce it.
- [hand-set] What the model has instead: the median over ten epochs of
  dB(20–45 Hz) − dB(0.5–14 Hz), through `100 / (1 + exp(−0.14 × (ratio + 19.5)))`,
  scaled by (1 − suppression ratio). The 0.14 and the 19.5 were typed in so the
  awake preset reads above 80 and surgical depth reads 25–50. No fit, no source.
- [measured] Because it is measured off the samples, the index is fooled the way
  a real one is: ketamine reads 85–88 while propofol at the same depth reads 36,
  and dexmedetomidine reads low without being propofol-deep. Neither is asserted
  anywhere; both fall out of the bands.
- [measured] A diagnostic rule that has now held three times: when a case reads
  the wrong depth, compare it with propofol at the same `ceGaba` first. At equal
  exposure the formula has always been fine, and the difference has always been
  in how much 20–45 Hz power that drug's table leaves. Twice this found a real
  bug (D-03, D-05) and once a guessed parameter (D-06).

**Options.**

1. Assert the index from the drug model. Reads correctly by construction, and
   teaches nothing about how a monitor can be wrong.
2. Measure it and retune its constants whenever a case reads off.
3. Measure it, and treat a wrong reading as evidence about the bands rather than
   about the formula.

**Decision.** Option 3. Steve declined to change the formula; nothing has yet
needed it. The constants remain hand-set and nobody has reviewed them against
real PSi or BIS distributions.

**What would change it.** A published index-against-exposure curve to calibrate
the logistic against, or a case that reads wrong while propofol at matched
exposure reads right, which would be the first real evidence against the formula.

**Residual risk.** The agreement with Morisson's mean BIS of 46–47 at 1 aaMAC
(D-09) is partly an accident of two hand-set constants. Teaching "the number
agrees with the literature" overstates it. What is defensible is the *ordering*
between drugs, not the absolute value.

---

## D-05 The ketamine adjunct moved the index the wrong way: fix the interaction, not the table

**Status** settled · **Decided** Steve picked the full fix on a card
("Yeah fix them"), 2026-12-25, PR 11 · **Lives in** `src/pharmacodynamics.js`
(`gabaAttenuation`), `docs/pharmacodynamics.md` under Ketamine

**Question.** Ketamine added to a steady volatile *lowered* the simulated index
(52 → 37 at 2.6% sevoflurane, age 50), where clinically a processed index rises.
Is the measured ketamine table wrong, or is the code around it?

**Evidence.**

- [published, full text read] Akeju 2016 *Clin Neurophysiol* (ketamine, n = 12):
  slow-delta +3.9 dB [3.0, 4.9], theta +5.4 dB [4.4, 6.4], beta −5.7 dB
  [−6.5, −4.7], gamma +1.8 dB [0.7, 2.8], power reduced across 9.2–26.9 Hz. All
  against an **awake** baseline, in patients given ketamine as the sole agent.
- [published, abstract read] Akeju 2016 *Clin Neurophysiol* (GABAA arm, n = 10
  isoflurane and n = 9 desflurane): ketamine added to a volatile *produced*
  13–40 Hz oscillations and significantly reduced the volatile's slow, theta and
  alpha power.
- [measured] **The measurement contradicted the model's own structure, not the
  published table.** Two code faults. `gabaAttenuation` reduced the
  anaesthetic's slow, theta and alpha but left delta untouched, although both
  Akeju papers report slow and delta as *one* band: the six-band split is this
  model's own, so attenuating half a source band was an artefact, and an adjunct
  dose piled ketamine's own +3.9 dB onto an untouched volatile delta. And
  subtracting ketamine's awake-referenced −5.7 dB of beta from a volatile's
  already-reduced beta says the opposite of what the same paper's GABAA arm
  found.
- [measured, after the fix, three seeds] 2.6% sevoflurane alone reads 39–41; a
  1.5 mg/kg adjunct bolus takes it to 60; 0.5 mg/kg gives 45–46. Ketamine as sole
  agent unmoved at 88 against propofol's 36. Nothing tagged `measured` changed.

**Options.**

1. Retune the index or ketamine's band values until the direction comes out
   right. Would have falsified a measured table to cover a structural bug.
2. Attenuate delta as well, i.e. apply one rule across all six bands, so that
   `gabaDb *= ketAtten`. The negative volatile beta and gamma entries are then
   lifted back toward awake by the same factor, which is what the GABAA arm
   describes. One coefficient, six bands, no new parameter.
3. Model ketamine's beta against the *current* state rather than against awake.
   Mechanistically the most defensible and needs a state-dependent term nobody
   has measured.

**Decision.** Option 2.

**What would change it.** A study giving band power for ketamine added to a
volatile at matched depth, against that volatile rather than against awake,
which would turn the ×0.45 attenuation from an assumption into a measurement.

**Residual risk.** The ×0.45 at full effect sets how much the index rises, and
it is an assumption; only the direction is measured. Do not teach the size of
the rise.

---

## D-06 The volatile read light: narrow a guessed gap rather than touch a measured one

**Status** settled · **Decided** Steve chose "both fixes, keep the agent
ordering" on a card, 2026-12-25, PR 11 · **Lives in** `src/drug-parameters.js`
(sevoflurane, isoflurane, desflurane beta and gamma)

**Question.** A volatile alone read about ten index points lighter than propofol
at the same effect-site exposure. Which parameter gives?

**Evidence.**

- [published, full text read] Akeju 2014 *Anesthesiology* (sevoflurane vs
  propofol, n = 30 each): sevoflurane shows higher theta and higher beta
  (12–25 Hz) power than propofol "at similar slow and alpha power". Only the
  *ordering* is measured, and even that at matched slow and alpha.
- [assumption] The model's gap was beta −4 and gamma −11 dB against propofol's
  −8 and −14, i.e. 4 dB and 3 dB clear. Both numbers were guesses.
- [measured] That gap put sevoflurane 1.9% at age 50 at index 58 and 1.5% in a
  90-year-old at 59, against Morisson 2026's mean BIS 46.2 at 1.00 aaMAC in
  over-70s. Narrowed to beta −7 and gamma −13, the same doses read 48 and 50,
  and propofol at 100 µg/kg/min reads 49.
- [measured] After the change the sevoflurane-versus-propofol difference rests
  on theta (+7 against +2 dB) and alpha peak frequency (9.2 against 10.3 Hz),
  both measured, rather than on a guessed beta gap. 1 dB of beta is left so the
  ordering still exists.

**Options.** (1) Retune the index. (2) Narrow the guessed beta and gamma gap.
(3) Leave it and treat the volatile as genuinely lighter at matched exposure,
which contradicts the only elderly dose-response figures we have.

**Decision.** Option 2. No parameter tagged `measured` changed, so the tag
tally stayed at 18 measured / 3 opinion / 33 assumption of 54 band parameters.

**What would change it.** Beta and gamma power for sevoflurane and propofol
against a common baseline at matched aaMAC. Akeju 2014 reports the comparison
only at matched slow and alpha power, which is not the same thing.

**Residual risk.** Agent ordering is now carried by 1 dB in beta plus the theta
and peak-frequency differences. It is visible on a spectrum but it is thin; a
resident asked to tell sevoflurane from propofol off the beta band alone would
be guessing, and so would the model.

---

## D-07 A vulnerable-brain axis separate from age, and how much of it to believe

**Status** settled · **Decided** Steve approved, 2026-12-25, PRs 4 and 7 ·
**Lives in** `src/drug-parameters.js` (`SENSITIVITY`), case-panel checkbox,
`docs/pharmacodynamics.md` "Sensitivity: a second axis, not more age"

**Question.** A quarter of Morisson's 70+ cohort burst-suppressed on an ordinary
induction and the rest did not, at the same mg/kg. The model had only age. Add a
patient-level axis, make age steeper, or leave it?

**Evidence.**

- [published, full text read] Morisson 2026, n = 239 aged ≥ 70: 61/239 (25.5%)
  suppressed at 1.31 vs 1.28 mg/kg (P = 0.414), lowest BIS 34 (26–41) vs 42
  (38–48), P < 0.001, and 28 (5–71) vs 1 (0–4) min with SR > 0 over the case at
  comparable aaMAC and comparable mean BIS. **Age did not differ**: 75 (73–80) vs
  76 (73–80), P = 0.585.
- [published] The paper's own preoperative EEG markers of the phenotype are
  weak: of 22 baseline variables only alpha peak frequency (8.24 vs 8.47 Hz,
  P = 0.004) and theta wPLI (0.07 vs 0.09, P = 0.044) separated the groups;
  EEG-only AUC 0.66 (0.57–0.74) against clinical 0.75 (0.68–0.81). Exploratory
  design, no multiplicity correction, no external validation.
- [measured] The multiplier was tuned by driving the signal chain, not derived:
  at 75 years on 1.3 mg/kg, ordinary reads a lowest index of 39 and vulnerable
  34, against their 42 (38–48) and 34 (26–41).
- [measured] It was ×1.9 while the model had no age term on hypnotic potency,
  because it was doing that job too. Once D-03 added the potency term, ×1.15 was
  what remained, which is also a more plausible amount of between-patient
  variation than 90%.

**Options.** (1) Steepen age. Contradicted by the paper's own null for age
within the cohort. (2) A separate multiplier on GABAergic hypnotic exposure, so
depth and suppression move together. (3) Model the preoperative EEG markers and
let the phenotype be predicted. The markers are too weak to carry it.

**Decision.** Option 2, at ×1.15, tagged `assumption (phenotype measured)`.
Deliberately **not** taken from the paper: the preoperative markers, and the
delirium association (16.4% vs 2.2%, unadjusted OR 8.4 [2.3–38.4] on 14 events
total), which is hypothesis-generating and not something a simulator should
teach as a number.

**What would change it.** A measured Ce50 or dose-response difference between
the phenotypes, rather than a difference in lowest BIS at a fixed dose.

**Residual risk.** Two readings to avoid. The checkbox is not a diagnosis: no
preoperative measurement in the model, or in the paper, identifies these
patients prospectively. And because age now dominates (the age term moves the
suppression threshold by 0.34 reference units over 40 years against this axis's
15%), a sensitive young brain does **not** suppress where an ordinary old one
does not. An earlier test asserted the opposite and was wrong.

---

## D-08 KNOWN FAILURE: post-induction suppression lasts too long

**Status** open, deliberately left · **Lives in** `src/pharmacodynamics.js`
(`makeIvKernels`), Teaching guide known-failures list

**Question.** How long should burst suppression last after an induction bolus?

**Evidence.**

- [published, full text read] Morisson 2026: median time with SR > 0 of 48 s
  (0–104), mean SR 2.1% (0–9.2), max SR 2.6% (0–17.5). Shallow and brief.
- [measured] The model gives a couple of minutes: 166 s on the docs' seed and
  122 s on seed 7, at 75 years on 1.3 mg/kg. Quote it as a range, not a number;
  it is seed-dependent.
- [measured] Before the redistribution split (D-03) it was five minutes, with the
  effect site peaking 5.6 min after the bolus against a real peak nearer 2 min.
  The split brought the peak to about 3 min.
- [assumption] The remaining cause is structural: the effect-site exposure stays
  just over the suppression threshold for as long as the bolus is near its peak,
  and nothing in a one-compartment effect site with two disposition phases makes
  that tip sharper. PR 4's soft toe on the suppression curve makes the
  near-threshold region shallower still.

**Options.** (1) Raise the suppression threshold so the window closes sooner,
which would break the 25.5% incidence that D-07 is calibrated to. (2) Add a
third disposition phase or a proper three-compartment model. (3) Leave it and
state it.

**Decision.** Option 3 for now. It is in the Teaching guide's known-failures
list.

**What would change it.** Someone wanting to teach the *duration* of
post-induction suppression rather than its occurrence. Then option 2, which is a
real piece of work and would need every bolus case re-measured.

**Residual risk.** A resident could take from this that post-induction
suppression typically runs for minutes. It does not: the paper's median is under
a minute, and the model is above their upper quartile.

---

## D-09 The 90-year-old cross-check is softer than it looked

**Status** settled; the docs were corrected rather than the model ·
**Decided** ours, inside Steve's standing merge-and-rebuild instruction,
2026-12-25, PR 11 · **Lives in** `docs/pharmacodynamics.md`, Teaching guide
90-year-old answer

**Question.** The 90-year-old integration case read a mean index of 47.5 at
1.06 aaMAC against Morisson's 46.2 and 47.0 at 1.00 and 1.04 aaMAC, with nothing
tuned for it. Is that the independent validation it appears to be?

**Evidence.**

- [measured] **The re-measurement contradicted the project's own published
  claim.** Re-run on main at f1755a3, sevoflurane *alone* at the same aaMAC in
  the same patient read nearer 58, and 1.8% at age 50 read 60. The 47.5 window
  also carries about 8% suppression plus the residue of a 1.0 mg/kg propofol
  induction and 2 µg/kg of fentanyl. So the agreement was between two multi-drug
  cases, not between a volatile dose-response and theirs.
- [published] Their mean BIS is itself a whole-case average including opioid and
  suppressed epochs, so even a matched comparison is soft.
- [measured] After D-06 narrowed the volatile's beta and gamma, sevoflurane alone
  reads 46 at 1.6% in the 90-year-old and 48 at 1.9% at age 50, so the
  dose-response and the integration case now agree with each other as well as
  with the paper.
- [measured] Also learned here: index figures in the docs are read-window and
  seed dependent. The old line "sevo 1.8% at age 50 reads 68" did not reproduce;
  it measured 59.5 over a 30 min run on main at 257b37a. Re-measure before
  quoting any of them.

**Decision.** State the weaker version. `docs/pharmacodynamics.md` was corrected
in the same PR and the Teaching guide carried the old claim in five places, all
chased down. The check stands as a soft cross-check, not a validation.

**What would change it.** A volatile-only dose-response in over-70s, without
opioid and without suppressed epochs in the averaging window.

**Residual risk.** This is the entry to re-read before anyone cites the model as
agreeing with published BIS values. One agreement, between two multi-drug cases,
partly on hand-set index constants (D-04), is not validation.

---

## D-10 An opioid needs two exposures, and both opioids share one table

**Status** settled · **Decided** Steve approved the scope on a card,
2026-12-25, PR 7 · **Lives in** `src/drug-parameters.js` (`refBolus`, `refRate`,
`eegRefMultiple`), `docs/pharmacodynamics.md` under Opioids

**Question.** The published opioid EEG signature is from 30–70 µg/kg of
fentanyl. Antinociception is near-maximal at a fiftieth of that. One exposure
scale cannot serve both, so what should `ce = 1` mean?

**Evidence.**

- [published, abstract read] Sebel 1981 *Anesthesiology*, n = 39 cardiac
  patients: fentanyl 30–70 µg/kg produces high-voltage slow delta, consistently,
  with no awareness and no burst suppression.
- [published, abstract read] Olofsen 2002 *Anesthesiology*, n = 36: remifentanil
  at 8 ng/ml raised the sevoflurane C50 for spectral edge by 80% but did **not**
  change the C50 derived from BIS. Supports the split: an ordinary dose acts on
  nociception without moving the processed index.
- [measured] With one scale set to the high-dose exposure, an ordinary 1 µg/kg
  remifentanil bolus was handed a 30 µg/kg fentanyl EEG: index 69 on its own,
  24 on top of an elderly induction (see D-03).
- [assumption] Remifentanil now shares fentanyl's high-dose table on a per-µg
  equipotency assumption. What is published is a class effect of mu agonism; the
  equipotency is ours.

**Options.** (1) Keep one scale at the high dose; an ordinary dose then blunts
nothing. (2) Keep one scale at the clinical dose; every ordinary dose then
prints slow delta. (3) Two exposures: a clinical reference dose for blunting,
and a multiple (×15) at which the EEG signature lives.

**Decision.** Option 3. Fentanyl 2 µg/kg and 0.03 µg/kg/min, remifentanil
1 µg/kg and 0.25, with the EEG signature at fifteen times that. Stimulus
blunting fell from exp(−1.6) to exp(−0.9) in the same change, because with a
clinical reference dose 1.6 would have blunted four fifths of a laryngoscopy.

**What would change it.** Dose-ranging EEG data for remifentanil specifically,
which would replace the equipotency assumption and probably the ×15.

**Residual risk.** The panel's remifentanil row exists mainly so Morisson's
induction can be ordered at all. The model will not teach anything true about
remifentanil's *own* EEG signature, because it does not have one.

---

## D-11 Infusions arrive with their loading dose, because otherwise they do nothing

**Status** settled · **Decided** Steve approved, 2026-12-25, PR 3 ·
**Lives in** `src/pharmacodynamics.js` (`loadOverMin`, `loadWeight`),
`src/ui/case-panel.js`

**Question.** With a 100 min effect-site half-life, a dexmedetomidine infusion
needs over eight hours to reach its own steady state, so the reference rate
meant nothing inside a one-hour teaching case. Fix the kinetics, fix the UI, or
model how infusions are actually started?

**Evidence.**

- [measured] Dexmedetomidine at 0.5 µg/kg/h reached ce 0.05 at 20 min. Propofol
  with no bolus left the index in the 80s for ten simulated minutes. A resident
  starting an infusion saw nothing happen.
- [published] The Akeju 2014 dexmedetomidine regimen was a 1 µg/kg load over
  10 min followed by an infusion, which is the reference the band table is
  against — and the panel could not order a load at all.
- [assumption] The plateau principle: a loaded infusion settles in about the
  loading interval. The intervals (propofol, fentanyl, ketamine 10 min;
  dexmedetomidine 15; remifentanil 5) are clinical practice, not fitted.

**Options.** (1) Shorten the effect-site half-lives so infusions bite sooner.
Would falsify the kinetics to fix the UI. (2) Make the resident give a bolus
first. Honest but it hides the drug behind a UI step. (3) Model an infusion as
coming with the loading dose that brings the effect site to its own plateau over
`loadOverMin`.

**Decision.** Option 3. The load is a real dose inside the model rather than a
reshaped curve, so the steady state is unchanged (the reference rate still means
ce = 1), stopping still washes out at `tHalfElim`, and turning a running
infusion up loads only the difference. Giving the load explicitly as well, which
the panel's Load button does, overshoots the plateau on purpose, as it does in a
patient.

**What would change it.** Nothing in the literature; this is a modelling
convention. It would need revisiting if anyone wanted to teach unloaded infusion
kinetics, where the point *is* that nothing happens for an hour.

**Residual risk.** A resident could conclude that infusions always take effect
promptly. The model is assuming a loaded start, which is a clinical choice, not
a property of the drug.

---

## D-12 Don't retune the absolute amplitude to the one absolute anchor we have

**Status** settled, with a known over-extension · **Decided** ours,
2026-12-25, PR 7 · **Lives in** `src/states.js` (`AWAKE_BASELINE`),
`docs/pharmacodynamics.md` "An absolute amplitude anchor, at last"

**Question.** Every other source reports dB against its own baseline, so nothing
fixes the simulator's absolute µV. Morisson 2026 prints absolute awake band
power. Retune `AWAKE_BASELINE` to it?

**Evidence.**

- [published, full text read] Morisson 2026 Table 2, 60 s eyes-closed
  preoperative EEG on a four-channel frontal montage, n = 239 aged ≥ 70, median
  (IQR) µV²: total 88.3 (44.9–238.5), delta 56.9, theta 4.7, alpha 3.5, beta 5.5,
  gamma 2.9; aperiodic exponent 1.12, offset 0.76.
- [measured] Our baseline is about 62 µV² in total at age 50 before background
  and age factors, which is the same ballpark as their 88.3. The *shape* is not:
  64% of their power sits in delta, where ours has beta as the largest band.
- [measured, from the model's own integration work] An awake blink swamps
  measured delta in this simulator even after artifact rejection (awake blink
  peaks reach 204 µV, emergence 251). A frontal montage with eyes closed collects
  ocular drift and blink transients in exactly the 0.5–4 Hz band, so their delta
  figure plausibly measures the same artefact.

**Options.** (1) Retune the whole baseline to their shape, importing a probable
ocular artefact as physiology. (2) Retune the total only. (3) Leave it, record
the comparison, and name the total as the number to come back to.

**Decision.** Option 3. `AWAKE_BASELINE` is also pinned to the AWAKE preset in
`src/states.js`, so the drug model and the preset states start from one picture;
moving it rescales every trace together without changing any drug's signature.

**Known over-extension, stated rather than fixed.** The age amplitude factor is
applied to the awake trace as well, although Purdon measured it only under
anaesthesia. Awake power does fall with age, but not necessarily by that factor,
so the awake end of an elderly case is the least defensible part of the model.

**Residual risk.** Nothing in this simulator fixes absolute amplitude. Do not
teach µV values off it, only shapes and relative changes.

---

## D-13 Don't chase 8.47 Hz: the awake alpha peak is montage-dependent

**Status** settled · **Decided** ours, 2026-12-25, PR 7 · **Lives in**
`src/params.js` (awake alpha peak, age slope), `docs/pharmacodynamics.md`

**Question.** Morisson measured an awake alpha peak of 8.47 Hz (8.22–9.24) in a
cohort of median age 76. The model, after letting the age shift apply to the
awake trace too, gives 9.5 Hz at 76. Steepen the slope to match?

**Evidence.**

- [published, full text read] 8.47 Hz, but on Fp1, Fp2, F7, F8: a prefrontal and
  frontal montage, where the posterior alpha rhythm is attenuated and a fitted
  peak reads low.
- [published, abstract only] Purdon 2015 gives the direction of the age-related
  slowing, not a slope.
- [measured] Matching 8.47 Hz at 76 with any plausible linear slope pushes the
  *anaesthetised* alpha peak to the bottom of the generator's alpha band in the
  elderly, where it stops being an alpha hump at all.

**Decision.** Apply the age shift to the awake trace (it previously applied only
with a drug on board, which was wrong), but do not steepen it. Their figure is
treated as a lower bound for a frontal montage; ours is unverified above 70.

**What would change it.** An awake alpha peak against age from a montage
comparable to the simulated one, or a measured slope rather than two endpoints.

**Residual risk.** Any awake alpha peak the model shows above age 70 is an
extrapolation, and the one published figure nearby is a full hertz lower.

---

## D-14 Pattern markers read the samples, with hand-set thresholds

**Status** settled; thresholds unreviewed · **Decided** ours for the
thresholds, Steve approved the design and the row flags, 2026-12-25, PRs 6, 8
and 9 · **Lives in** `src/features.js` (the `T` table)

**Question.** Should the teaching labels ("Spindles", "Steady alpha", "Theta
hump", "Fast activity", "Bursts") be taken from the drug model, which knows the
answer, or detected from the drawn samples?

**Evidence.**

- [measured] Detecting from the samples means a label can be wrong exactly where
  a monitor's would be: muscle read as gamma, a waxing alpha read as a spindle, a
  hand-muted band missing. Nothing in `features.js` knows which drug is running.
- [measured] Spindles separate from propofol alpha on the *envelope's own
  rhythm*, not on peak frequency or amplitude: the share of envelope variance at
  0.08–0.5 Hz is 0.58 on dexmedetomidine against 0.38–0.41 on the others. The
  model's own detector fires on 60–69% of dexmedetomidine epochs (4 seeds) and 0
  of 2000 propofol epochs.
- [hand-set] Every threshold in the `T` table (alpha share 0.10, alpha
  prominence 14 dB, spindle 11.5 Hz and pulsing 0.42, theta share 0.1 and
  prominence 4 dB, fast share 0.03, slow share 0.3, muscle ratio 8) was set by
  running the simulator's own states and looking at where the two populations
  sit. Not fitted, not published, and Steve has not reviewed them.
- [measured] A real bug this surfaced: `simulation.js` passed `flat || artifact`
  as one flag, so Bursts fired on rejected blink epochs. Awake false marks went
  from 15, 6 and 11 per 497 epochs to 0 across three seeds once a burst required
  a flat epoch that was *not* rejected. A blink is not a flat stretch.

**Decision.** Detect from the samples. Labels default off, with per-pattern
switches and a quiz mode, and row flags only on the alpha and theta rows (none
for fast activity, which spreads across beta, gamma and muscle, or for bursts,
which gate every row), plus a line saying the rows are the recipe, not what a
monitor gives you.

**What would change it.** Steve's review of the thresholds, which is still open.
They are the most likely place for a label to be confidently wrong.

**Residual risk.** The thresholds are tuned to *this simulator's* populations,
so the detector's agreement with the drug model is not evidence that the same
thresholds would work on a real recording.

---

## D-15 The 140 µV artifact threshold is hand-set

**Status** settled, hand-set · **Decided** ours, 2026-12-25 · **Lives in**
`src/metrics.js` (`ARTIFACT_UV`), painted in `src/ui/monitor.js`

**Question.** Where should epoch rejection sit, and what should the resident see
when it fires?

**Evidence.**

- [hand-set] 140 µV on any channel. Chosen to sit above large slow waves and
  below blinks. Not a published Masimo number.
- [measured] It separates the populations cleanly in this model: awake blink
  peaks reach 204 µV and emergence 251, while induction, surgical and suppression
  stay under about 70 µV. Almost every rejected epoch is the blink generator.
- [measured] While an epoch is rejected the index holds its last value, the
  spectral edge breaks, ARTF% counts it, and pattern markers are off for that
  epoch — which is the teaching point, and is why the white columns needed an
  explainer in the UI.

**Decision.** Keep 140 µV and explain the white columns rather than hide them.

**What would change it.** A published rejection threshold for the SedLine, or
any real recording to check the separation against.

**Residual risk.** The clean separation is a property of the generator's blink
amplitudes, which are themselves hand-set. On a real trace, EMG and electrode
pops would land in between.

---

## D-16 KNOWN FAILURE: adjunct ketamine barely moves the index on dexmedetomidine

**Status** open, deliberately left · **Lives in** `src/pharmacodynamics.js`
(`gabaWeights`), Teaching guide known-failures list

Ketamine added to a volatile or to propofol now raises the index correctly
(D-05), but added on top of dexmedetomidine it moves it from 17.9 to 18.7 in the
90-year-old three-drug case [measured]. The attenuation rule applies only to the
GABAergic pattern, and dexmedetomidine's effect-site exposure is handled outside
`gabaWeights` — which is mechanistically right, since dexmedetomidine is an
alpha-2 agonist, not a GABAergic.

Nobody has measured ketamine added to dexmedetomidine [published: nothing
found]. Extending the attenuation to it would be inventing an interaction. Left
as it is, and stated in the known-failures list. What would change it: any study
of that pair.

**Residual risk.** This is exactly the drug combination the project's motivating
case uses (90-year-old, sevoflurane, ketamine, dexmedetomidine), so the thinnest
part of the model is the part the headline case depends on.

---

## D-17 Peak-max versus trough-max alpha: built, but as a depth sign, not a vulnerability marker

**Status** settled · **Decided** Steve approved the plan card, 2026-12-27, PRs
16 and 17 · **Lives in** `src/generator.js` and `src/params.js` (`coupling`),
`src/closeup.js` (`CLEAR`), `src/ui/closeup.js`, wave-panel switch, Teaching
guide

**Question.** Should the simulator produce phase-amplitude coupling between the
slow wave and the alpha envelope, and is "peak-max versus trough-max separates
the healthy from the vulnerable brain" a teachable claim?

**Evidence.**

- [measured] The simulator made **neither** pattern: every band was independent
  in `src/generator.js`. Signed coupling 0.00–0.01 (sd 0.07–0.10) across three
  states, three drug cases and emergence, 20 seeds × 60 s. So this needed a
  generator change, not a new view.
- [published, abstracts only] **The premise we started from is not supported.**
  Purdon 2013 PNAS (10.1073/pnas.1221180110, n = 10 volunteers) describes
  peak-max in profound propofol unconsciousness and trough-max going in and out:
  it is about *depth*. Gutiérrez 2021 *Anesth Analg*
  (10.1213/ANE.0000000000005262, MoCA < 26 n = 12 vs n = 23) found the
  low-cognition group had **stronger** peak-max at the same age-adjusted MAC,
  which the authors read as possible relative overdose — the opposite direction
  to "weak coupling marks a vulnerable brain". Li 2024
  (10.1088/1361-6579/ad46e0, desflurane, n = 41) found the pattern less
  pronounced with age.
- [measured, prototype] Alpha gain `1 + d·tanh(slow/rms)`, rescaled to hold the
  alpha RMS, with d = 0.7 gives +0.47 / −0.44. Eight-second views read the right
  way in 167 of 180, wrong in 0, too weak to call in 13. Crest and trough spectra
  match within 0.5 dB in every 1 Hz bin over 20 runs, so the "invisible on the
  spectrum" teaching point holds and is the reason the close-up exists.
- [measured, as shipped] Detection is the correlation of alpha's outline with the
  slow wave, read off the drawn samples, named when it exceeds 0.25 in size
  [hand-set]. Over 20 one-minute runs per cell it named the pattern in 16–20 of
  20 at surgical depth and on propofol, dexmedetomidine and burst suppression,
  and never named one when coupling was off. Awake it fires in 1–4 of 20, which
  is noise in a trace with no slow wave to couple to.

**Options.** (1) Don't build it; the model simply lacks a real emergence
signature. (2) Build it and teach it as the vulnerability marker we originally
had in mind. (3) Build it, default it off, and teach it as a depth and
transition sign with the cognition finding stated as the authors read it.

**Decision.** Option 3. `coupling` defaults to 0, so with the switch off the
output is byte-identical to before on all four preset states tested; clearing
changes, choosing a state or switching mode resets it. The close-up says the
pattern is set by hand and does not follow the depth of the case.

**What would change it.** A study measuring the coupling direction against depth
within patients, which would let a drug or a depth set it instead of a switch.

**Residual risk.** Three things a resident could wrongly take away. No drug in
this model produces the pattern: a human sets it, so it cannot be used to show
that propofol causes peak-max. Its strength is hand-set. And the example seed was
chosen out of 60 because it shows both patterns plainly, so it is a clean case,
not a typical one.

---

## D-18 Three volatiles, one table

**Status** settled · **Decided** ours, 2026-12-25, PR 2 · **Lives in**
`src/drug-parameters.js`

Isoflurane and desflurane are modelled as sevoflurane with different wash-in
speeds and their own MAC-40 values (1.17% and 6.6%, taken as given [opinion]).

[published, abstract read] Akeju 2016 *Clin Neurophysiol* (GABAA, n = 10 and 9)
found isoflurane and desflurane both produce large slow oscillations with
coherent frontal alpha and theta, so grouping them is justified at the level of
the pattern. The small numeric differences between the three are not sourced,
so inventing them would be worse than sharing one table.

**What would change it.** Band power for isoflurane or desflurane against a
common baseline at matched aaMAC.

**Residual risk.** The simulator cannot teach anything about choosing between
the volatiles on EEG grounds, and should not be used to.

---

## D-19 Drug effects are summed in log power, which has nothing behind it

**Status** settled by necessity · **Decided** ours, 2026-12-25, PR 2 ·
**Lives in** `src/pharmacodynamics.js`, `docs/pharmacodynamics.md` "Combined
drugs: read this before trusting the 90-year-old case"

**Question.** How should two or three agents combine?

**Evidence.**

- [published] MAC additivity for the GABAergic hypnotics (propofol and the
  volatiles summed in `ce`, sharing one blended band profile) is standard
  clinical pharmacology.
- [published, abstract read] Akeju 2016's GABAA arm measures the *direction* of
  one interaction only: ketamine attenuating the GABAergic slow / theta / alpha
  pattern. Its size is not measured, hence ×0.45 [assumption].
- [published: nothing found] Nothing this module draws on covers
  dexmedetomidine with a volatile, ketamine with dexmedetomidine, or all three
  together — which is the project's motivating case.
- [assumption] Everything else is summed in dB of power, which is a modelling
  convenience with no evidence behind it. Also assumed: that ketamine relieves
  burst suppression (×0.5 at full effect) and that a noxious stimulus does. Both
  are mechanistically reasonable and clinically familiar; neither is quantified.

**Options.** (1) Refuse to model combinations, which removes the case the whole
project was asked for. (2) Sum in log power and say so. (3) Invent interaction
terms per pair.

**Decision.** Option 2, with the docs saying it in those words, and the Teaching
guide framing the combined case as "here is what the three signatures would look
like if they simply added, and here is the one place we know they do not".

**Residual risk.** The headline teaching case is a plausible composition of three
separately measured signatures, not a reproduction of any recording. That
sentence should survive every future edit of the guide.

---

## D-20 OPEN: what nobody has reviewed yet

Listed so they are not mistaken for settled.

- **The preset states.** `src/states.js` amplitudes, state timings and ramp
  durations are hand-set for a middle-aged adult and have never had Steve's
  clinical review. Everything else is anchored to them: `AWAKE_BASELINE` equals
  the AWAKE preset, and the age reference is 50 to match.
- **The index constants** (D-04) and the **pattern-marker thresholds** (D-14),
  both hand-set.
- **The 90-year-old case** as a clinical picture, as opposed to its individual
  parameters.
- **Event sizes.** Every stimulus and EMG value in the events table is opinion or
  assumption. There is no trial giving band amplitudes before and after skin
  incision at fixed depth. The one quantitative anchor, Ebensperger 2025 BJA
  (n = 14,770, abstract only), says arousal episodes become more frequent and
  longer with age, which supports the direction and nothing about size.
- **Context-sensitivity.** One effect compartment per drug: an hour of propofol
  washes out as fast as five minutes of it. Wrong for any long case.
- **Not modelled at all:** hypothermia, hypotension, hypoglycaemia, cerebral
  ischaemia, seizure, nitrous oxide's band effects (all assumptions), sex, ASA,
  comorbidity, and weight beyond per-kilogram dosing.

---

## D-21 Blank the spectral edge during artifact, because the index already skips it

**Status** settled · **Decided** ours, 2026-12-27, PR 18 · **Lives in**
`src/metrics.js`, `src/ui/monitor.js`

**Question.** The index holds its last value through any 4 s window containing a
rejected sample (D-15). The spectral edge did not. What should the edge show
while a blink is in the window?

**Evidence.**

- [measured] After a blink, an awake patient's edge read about 5 Hz instead of
  25, because the blink transient puts most of the power below 4 Hz. It did so
  in epochs that were **not** painted white, since the white column marks the
  rejected epoch and the analysis window is longer than one epoch. Awake, that is
  about 23% of epochs.
- [measured] The index was already immune, by holding through artifact. So the
  two numbers on the same screen disagreed about whether the signal was usable,
  with no way for a resident to tell which to believe.
- [published] Nothing was found on how the SedLine itself handles SEF during
  rejected epochs, so there is no behaviour here to copy.

**Options.** (1) Leave it. Arguably more honest about what a corrupted window
does to a band-based measure, and leaves the resident reading an edge of 5 Hz on
an awake patient with no indication why. (2) Blank SEFL, SEFR and the white line
until the blink has left the window, matching what the index already does.
(3) Reject the epoch outright, which would also stop the spectrogram and overstate
how much data a blink costs.

**Decision.** Option 2, with the close-up's new Artifact panel showing the index
and the edge under a blink beside a clean stretch, so the blanking is the lesson
rather than a hidden fix.

**What would change it.** Any documentation of what the real monitor does, which
would be worth matching even if it is uglier.

**Residual risk.** Real monitors do display a corrupted edge, and this model now
does not, so it teaches the artifact's *extent* rather than its appearance.
Blinks are also the only artifact simulated: there is no movement or
electrocautery artifact, which is where a real case loses most of its data.

---

## D-22 The Waves view splits the trace exactly, which is why the buffer is short

**Status** settled · **Decided** ours, 2026-12-27, PR 20 · **Lives in**
`src/simulation.js` (`comps`, `RING_N`), `src/generator.js` (`COMPONENTS`),
`src/ui/closeup.js`

**Question.** The frozen close-up's Waves view takes eight seconds apart into
slow, delta, theta, alpha, beta, gamma and the rest. Filter the frozen samples,
or keep each component the generator already made?

**Evidence.**

- [measured] Filtering cannot reproduce the split. The generated bands overlap in
  frequency, so a band-pass of the summed trace does not return the component
  that went in, and the parts would not add back up to the trace on screen. The
  stored components do, which the tests assert.
- [measured] The cost is memory, and it is the real constraint on how far back a
  close-up can look. `RING_N` holds 60 s, and the nine components across four
  channels are stored for that same minute: at 250 Hz in Float32 that is about
  2.2 MB a minute, against 0.24 MB for the four raw channels alone. Lengthening
  the scrollback to the 5–10 min that was queued multiplies that figure, not the
  smaller one.
- [measured] The view is a picture only: the switches and the 0–3× amounts touch
  neither the running case, its index, the sample buffer nor the live sweep.
  Switching a wave off never rescales the others, and the rows' shared scale comes
  from the six bands, so a blink can run off the edge of "The rest".

**Options.** (1) Band-pass the frozen samples. Cheap in memory, and the
decomposition would not sum to the trace, which is the one thing this view is
for. (2) Store every component for the whole buffer and read them back exactly.
(3) Store components only while a close-up is open, which needs the samples
before the freeze and so does not work.

**Decision.** Option 2, with the panel saying plainly that a real monitor cannot
do this.

**What would change it.** Wanting a much longer scrollback. Then the honest trade
is storing components for a shorter window than the raw trace, rather than
filtering. (Ten minutes turned out not to need that trade: see D-23.)

**Residual risk.** The switches change only the frozen picture, so the index does
not respond to them and a resident could reasonably expect it to. This is the
inverse of the live band sliders, which *are* fully coupled to the monitor and do
move the index. Worth saying out loud when teaching with both.

---

## D-23 The close-up looks back ten minutes, one minute at a time

**Status** settled · **Decided** Steve, 2026-12-27, approved the cap, the
one-minute view and the spectrogram tap; keeping the examples at 60 s is ours ·
**Lives in** `src/simulation.js` (`KEEP_S`), `src/closeup.js` (`snapshot`,
`minuteEnd`), `src/ui/closeup.js`

**Question.** How much signal to keep, so that a resident can compare the trace
before and after a drug comes on, without slowing the app on a phone?

**Evidence.** All in headless Chromium; the phone is an emulated screen with the
processor slowed fourfold, not a real phone or Safari.

- [measured] Page memory is 7 MB with 1 minute kept, 17 MB with 5 and 29 MB with
  10. Script time per frame does not change: about 0.7 ms on desktop and 3 ms on
  the phone, of 16.7 ms available.
- [measured] Analyzing all ten minutes at once takes about 0.1 s on desktop and
  0.4 s on the phone, against 0.03 s on the phone for one minute.
- [measured] The ready-made examples each run their own simulation. Left to keep
  ten minutes too, they take the page to 103 MB; at 60 s it is 38 MB.

**Options.** (1) Five minutes. (2) Ten, for the trace and its separate waves.
(3) Ten for the trace and fewer for the waves, which would make the Waves view
fail on older minutes. (4) No cap, which grows for as long as the case runs.

**Decision.** Option 2. Ten minutes is the spectrogram's default width, so
whatever is on it can be opened. The minute in view moves; it does not grow.

**What would change it.** A real phone that struggles with it.

**Residual risk.** With the spectrogram zoomed out past ten minutes, a tap on
older signal opens the oldest minute kept instead. The white box and the line
beside the buttons say so, but a resident could miss it.

---

## D-24 The BIS panel maps our index through two published curves, not a new algorithm

**Status** settled · **Decided** Steve, 2026-12-31, on a card offering three
mappings; the clamps, the lead cap and the EMG size are ours · **Lives in**
`src/bis.js`, `src/ui/bis-panel.js`, `src/simulation.js`

**Question.** Steve asked for a BIS trend as a separate monitor, based on
literature correlating BIS with SedLine's PSI. BIS's algorithm is proprietary,
so nothing here can compute BIS. What should the second number be derived from?

**Evidence.** Three studies recorded both indices on the same patients.

- [published, **full text read**] Soehle 2010 (*Br J Anaesth* 105:172-8),
  propofol in 17 patients driven to burst suppression and back, twice, with both
  indices fitted to one estimated effect-site concentration by NONMEM. Typical
  values: PSI E0 89.3, Emax 1.9, Ce50 1.38 µg/ml, gamma 1.6, ke0 0.103/min; BIS
  92.3, 8.6, 1.92, 1.48, 0.131/min. Pk 0.87 and 0.86, so neither predicted depth
  better. PSI was 10 to 15 points below BIS at high concentrations. Its own
  equation is `E = E0 + (Emax - E0) * Ce^g / (Ce50^g + Ce^g)`, with
  `dCe/dt = (Cpl - Ce) * ke0` and plasma from the Schnider model; that is the
  equation implemented, not a reconstruction.
- [published, full text read] Three limits in the same paper's methods, found
  only on reading it in full, each of which this map inherits: the PSI came from
  a **Hospira PSA 4000 running release 3.00.09**, the predecessor device to the
  SedLine, and the BIS from an A-2000 XP; every patient received **oral
  midazolam 7.5 mg** 45 min before induction, so the exposure is propofol on a
  benzodiazepine premed rather than propofol alone; and **age was restricted to
  18-65, mean 36 (SD 12)**.
- [published, full text read] Shiraishi 2025 (*BMC Anesthesiol* 25:566),
  remimazolam, 60 adults, 994 simultaneous pairs: r 0.89,
  PSI = 0.936 x BIS − 7.26, R² 0.79, mean BIS − PSI +10.9, limits of agreement
  −7.8 to +29.5. The gap was smallest awake and largest at intubation and
  emergence; the EMG effect on it was a few points, not tens.
- [published, abstract read] Soehle 2008 (*Anesthesiology* 109:799-805),
  sevoflurane, 22 patients: same ordering, BIS faster, PSI using more of its
  range, equal Pk. No curve constants published, so nothing is fitted to it.
- [measured] Running our index through the PSI curve and out of the BIS curve
  gives BIS 56 at index 40, 46 at 30 and 22 at 10. The straight line gives 50.5,
  39.8 and 18.4. The two disagree by at most 12 points across the range, which
  is inside Shiraishi's limits of agreement.

**Options.** (1) The two concentration-effect curves back to back, with a lead
and an EMG term. (2) Shiraishi's straight line alone. (3) A second index
computed from the signal with its own band weighting.

**Decision.** Option 1, Steve's pick. Soehle is the only source that fitted both
indices to one drug concentration, so eliminating the concentration is a sourced
operation rather than an assumed one, and it carries the floor and the lead,
which a straight line cannot. Option 3 was rejected because any band weighting we
chose would be invented and would read as a real BIS.

**Ours, inside that.** Above PSI's E0 of 89.3 and below its Emax of 1.9 the
curves say nothing, so both ends are straight lines, to 100 at 100 and to 0 at 0;
the upper anchor was checked against Shiraishi's awake pair (PSI 90.8, BIS 93.5)
and lands within 2 points. The EMG lift is 4 points at EMG 100, starting at 40,
which is Shiraishi's own cut-off; the direction and the smallness are measured,
the size and the scaling are not.

**Dropped after measuring, although it was in the approved scope.** The ke0
difference was to be applied as a 124 s lead on the index's own slope, so that
BIS turned first. It does not survive contact with the model.

- [measured] At steady surgical depth the simulated index has an SD of 1.6
  points. A 124 s lead on a slope taken over 10 s gives the derived number an SD
  of 28 points, over 30 s 13 points, over 60 s 5.6. Only a 120 s window is quiet
  (0.9), and the mean is unbiased throughout, so this is noise and nothing else.
- [measured] With that 120 s window the lead vanishes on the transitions it was
  meant for: through an emergence, the panel crossed 70 six seconds before the
  unled map and crossed 55 three seconds after it.
- [measured] Emergence here moves the index from 37 to 70 in about 50 s, so a
  124 s lead is longer than the whole transition and would put BIS at the end
  state before the change began.

So BIS follows the index with no lead. The constant stays in `src/bis.js`, used
by nothing, with the measurements beside it, and the Teaching guide states the
omission rather than the behaviour.

**What would change it.** A study that fits both indices to a volatile or to
propofol with an opioid, which is what the simulator mostly runs, or one that
uses a SedLine rather than the PSA 4000. For the lead, slower state transitions
and a steadier index: both faults are the model's, not the patients'. A
published map in the elderly would matter more still: Soehle excluded anyone
over 65 and averaged 36, Shiraishi averaged 48.9, so nobody in either study was
the age of the cases this simulator is most used for, and our index already
carries a separate age term.

**Residual risk.** A resident could read the second panel as a real BIS and
conclude that this simulator predicts what their BIS monitor will show. It will
not: the map inherits every error in the simulated index, adds a calibration
from 17 premedicated patients aged 18 to 65 on a device the SedLine has since
replaced, and the measured spread between real monitors was 38 points wide.
The panel says so, and the Teaching guide says it again, but the number is large
and the caveat is small print.

---

## D-25 The index was given a muscle term, so that paralysis can fool it

**Status** settled · **Decided** Steve, 2026-12-31, on a scope card · **Lives in**
`src/metrics.js` (`simulatedIndex`, `MUSCLE_REF`, `NO_MUSCLE_CEILING`),
`src/drug-parameters.js` (the five blocking drugs, `BLOCK`,
`DRUGS.ketamine.emgFloor`), `src/pharmacodynamics.js`, `test/paralysis.test.js`,
PR for the paralytics

**Question.** Rocuronium was asked for, together with whatever the literature
says paralytics do to a processed EEG monitor. The literature is unanimous and
the model could not reproduce any of it. Should the index be changed so that it
can?

**Evidence.**

- [published] In ten fully conscious volunteers given suxamethonium or
  rocuronium, with responsiveness confirmed by isolated forearm, BIS fell in two
  stages — an immediate step to about 80, then a sharp drop several minutes later
  — reaching lowest values of 44 and 47 on the two monitor versions, with periods
  below 60 for several minutes in some subjects, and no recovery until movement
  returned (Schuller 2015 Br J Anaesth, abstract read). 44 and 47 are nadirs, not
  a level the index held, and the ceiling here treats a nadir as a floor. The same recordings replayed to a GE Entropy gave State Entropy
  below 60 in eight of nine rocuronium trials (Schuller 2023, abstract read), and
  to a Conox gave qCON below 60 in fifteen of nineteen (Schuller 2025, abstract
  read). An earlier three-volunteer study saw BIS reach 33, and 9 on a repeat
  (Messner 2003, abstract read). Adding recorded EMG back onto anaesthetised EEG
  raises the indices again (Lichtenfeld 2024, abstract read).
- [published] The editorial this work started from makes the mechanism explicit
  and shows it: its figure 1 puts a conscious volunteer paralysed with rocuronium
  beside a patient under 2% sevoflurane, and the two spectrograms look alike
  (Schuller et al. Br J Anaesth, advance access 5 December 2026, full text read).
- [measured] The model could not show any of it. Awake, muscle carries only 7.1%
  of the 20–45 Hz power in this signal; brain beta and gamma carry 92.4%. So
  removing the muscle drops that band by 0.3 dB and the index by 0.4 points,
  from 92.0 to 91.6 across seeds 1, 7 and 13. Reaching 46 through the existing
  ratio alone would need an 18 dB fall.
- [measured] Absolute fast power cannot separate the two cases that must be
  separated. Awake-and-paralysed measures 13.8 dB over 20–45 Hz; ketamine as the
  sole agent measures 14.2–15.7 dB. Any rule built on how much fast power there
  is would treat them alike, and real monitors do not: BIS stays high under
  ketamine.
- [hand-set] Nobody has published this test on a SedLine, and no one has
  published a dose–response curve from frontalis EMG to any index.

**Options.** (1) Leave the index alone and teach the lesson from the spectrogram
only; nothing to recalibrate, but the model shows the opposite of what is
published. (2) Give the index an explicit muscle term. (3) Also cut the awake
beta and gamma amplitudes so that muscle really carries most awake fast power,
which is what the editorial describes, but which rewrites the awake preset every
age and drug number is calibrated against.

**Decision.** Option 2, chosen by Steve on the card. The term is a ceiling, not
an addend: with no detected muscle the index cannot read above 47 however fast
the EEG is, and the ceiling lifts to 100 as measured EMG rises to 25%. A ceiling
was the only shape that satisfies three anchors at once. An addend would have
had to be subtracted from the base curve to keep the awake preset at 92, which
would have pulled every anaesthetised reading down with it; a ceiling never
bites at depth, because the ratio has already put the number below it. Measured
after the change: an awake 34-year-old given 0.6 mg/kg of rocuronium reads 92,
75, 57, 47 over two and a half minutes, which is the published two-stage fall,
and no preset state moved at all (awake 91.9, induction 35.2, surgical 35.2,
burst 9.5, emergence 91.9, each identical to its uncapped value).

Two consequences had to be paid for, and they are ours, not Steve's. The first
is `DRUGS.ketamine.emgFloor`: the ceiling broke both ketamine integration tests,
because the model's sedation term had ketamine abolishing muscle, which the drug
does not do. Ketamine preserving and raising muscle tone is standard
pharmacology, and EMG is part of why an index reads high under ketamine, so a
floor was added at 0.45 of the awake muscle level. The size of that floor is
calibration to ourselves, squeezed between two of our own thresholds: raising it
to 0.75 restored the old readings but silenced the fast-activity marker under
ketamine, because that detector vetoes a fast-power call when there is muscle
above 50 Hz, which is the right rule and was simply never exercised before.
At 0.45 the measured EMG is 12–15%, the marker fires, the adjunct dose reads 63
against 38, and ketamine alone reads 74–77 where it read 88–90 before this work:
the ceiling is holding it down a little, and that is a real change to a
previously settled number. The
second is that the index's spread in a paralysed patient — which is most real
cases — now runs from about 5 to 47 rather than to 92. That is a real loss of
resolution at the light end, and it is also what the published failure means.

**A second cost, found after the BIS panel thread checked this against its own
map (PR 23/D-24).** That check began from a misreading, theirs and then ours:
44 and 47 are the lowest values two BIS monitor versions reached, not a band the
index sat in, and most of the recorded time was above 60. So there was never a
range for a derived BIS of 62 to fall outside of, and the suggestion of a
ceiling near 44, or of 35 via Shiraishi's regression, was withdrawn. What
remains from it are two real findings. The first is the shape: our fall is one
sigmoid over two and a half minutes, and theirs was an immediate step to about
80, a plateau of minutes, then a sharp second drop. Nobody has explained the
plateau, so nothing was invented to reproduce it, and it is now a known failure
in the guide. The second is larger. The
ceiling applies to any muscle-free recording, so with it in place no paralysed
patient can read above it however light they are, and a real monitor does rise.
That is not a bug in the shape chosen: no monotone function of one spectral
ratio can place an awake paralysed volunteer at 47 and a lightly anaesthetised
paralysed patient at 70, because the volunteer's ratio is the higher of the two.
Real devices escape it only by blending several subparameters. [measured] at
ceiling 47, a propofol infusion at 100 µg/kg/min reads 47 against 50 uncapped,
across seeds 3, 7 and 11; at 55 or 60 nothing in the model moves except the
paralysed volunteer; at 35, sevoflurane 1.4% falls from 59 to 49 and
dexmedetomidine from 41 to 35. Put to Steve with those numbers.

**A third finding, from looking for better evidence for the floor at Steve's
ask (2026-12-31), revised 2027-01-01 when Steve supplied the full text.**
[published] Vereecke HEM et al, *Anesthesiology* 2006;105:1122-34, **full text
read**. Forty-two ASA I-II patients aged 18-65, no premedication, 41 analysed,
randomised to control, ketamine 0.4 mg/kg then 1 mg/kg/h, rocuronium 0.9 mg/kg,
or both, at a propofol and remifentanil pseudo-steady state with a laryngeal
mask, a silent theatre and no surgery, watched for 15 min. It is the one study
found that separates a muscle effect from a cortical one.

Read from the abstract alone it looked worse for this model than it is. Two
analyses were run. Within groups, against each patient's own baseline,
rocuronium lowered BIS, the A-Line index and response entropy but not state
entropy, and ketamine alone changed neither BIS nor the A-Line while raising
both entropies. Between groups, after subtracting each patient's baseline and
comparing with the control arm, which is the analysis with the baseline
variability taken out, rocuronium moved nothing for the A-Line or either
entropy, and moved BIS on exactly one of the fifteen minutes. The authors read
the within-group fall as mostly a collapse of between-patient spread: muscle is
a large part of the baseline variability of these indices, so removing it pulls
the mean down without the recording having changed in the way a lighter patient
would change it. Their BIS monitor flagged no muscle in any patient in the
study, at a plane deep enough that three or four patients in each group were
burst suppressing.

What follows for us is narrower than the abstract suggested, and partly in our
favour. [1] The entropy result is decisive and is the real finding: rocuronium
could not dampen the rise in response and state entropy that ketamine produced,
so that effect is cortical and survives paralysis. [2] On BIS the study cannot
separate the mechanisms. The only BIS comparison that bears on the floor runs
the other way: ketamine raised BIS less when rocuronium was given with it, over
minutes 3 to 8 but not 9 to 15, which is weak evidence that part of ketamine's
BIS effect *is* muscular. So `emgFloor` is undefended rather than refuted.
[3] The direction conflict previously recorded here against
`test/paralysis.test.js`, which asserts a sevoflurane case reads within 5 points
paralysed or not, does not survive the full text. One significant minute in
fifteen in the between-group analysis is not a rocuronium effect on an
anaesthetised patient, and the authors say as much for the other three indices.
The assertion stands; its 5-point tolerance is still this model's own number and
not theirs. [4] A limit to carry forward: at this depth there was almost no
muscle left to remove, so the paper says nothing about a light or awake
paralysed patient, which is the case this simulator teaches. Schuller's awake
volunteers remain the only evidence for that.

**A fourth finding, 2027-01-01, from the paper Vereecke cites and Steve then
supplied.** [published] Dahaba AA et al, *Anesth Analg* 2004;99:781-7, **full
text read**. Thirty ASA I-II patients aged 18-59, held at a stable BIS near 40
on a propofol target-controlled infusion at 3.6 µg/ml with remifentanil, given
mivacurium 0.15 mg/kg, with both a BIS 3.4 and a BIS-XP sensor on the same
forehead and mechanomyography at the adductor pollicis. This is the direct
measurement that was missing.

It settles two things in this model's favour and opens one failure. [1] Through
complete block and every stage of recovery, neither index moved: BIS 3.4 sat at
44-45 and BIS-XP at 40-41 from a train-of-four of zero back up to 100% T1
recovery. That is the assertion in `test/paralysis.test.js` that an anaesthetised
patient reads the same paralysed or not, measured in patients rather than
assumed, so the test now has a source. [2] It also supports the ceiling *level*
against the lower alternatives considered on the card. Those patients were fully
paralysed, at a plane where the BIS monitor registered no muscle at all, and
still read 40 to 45. A ceiling at 35 would have contradicted them directly; 47
sits just clear of the range they occupied. That argument was previously only
internal to the model.

[3] The failure it opens is a transient this model cannot produce. One minute
after the relaxant, BIS 3.4 rose from 43 ± 4 to 49 ± 7 and BIS-XP fell from
41 ± 3 to 35 ± 3, both significant, and both were back to baseline by 2.5 ± 1
min. Two monitors reporting the same event in opposite directions is an artifact
of their artifact-recognition, not a change in the brain; the authors offer the
afferentation theory, that the muscle stretch receptors near the electrodes
change state, and call it speculation. Nothing here moves the index except
muscle power, so the simulator shows no transient at all. It is now a known
failure in the guide, and it was not invented, because two devices disagreed
about its sign.

Dahaba also reconciles the literature in a way worth teaching: whether a blocking
drug moves a depth index depends on how much muscle the recording carried before
it was given. Awake volunteers have a lot and fall furthest; a lightly sedated
patient with measurable muscle falls; a patient deep enough to have none does
not move. The two studies it draws that from, Greif 2002 in volunteers and
Vivien 2003 in intensive care, were not read here and are reported at second
hand.

One detail from the Vereecke discussion supports the shape of the term rather
than its size. Each device defines muscle in a different band: 70-110 Hz for BIS, 65-85
for the A-Line, 32-47 for the entropy monitor. The entropy band sits inside the
frequency range that monitor's own fast-activity calculation rewards, which is
why response entropy falls with paralysis by construction. The index here takes
20-45 Hz as its fast band and measures muscle at 50-110 Hz, so it has the same
structural dependence, which is the mechanism worth teaching.

The floor stays, because the alternative is a paralysed ketamine patient reading
47 *and* an unparalysed one reading 47, which is wrong twice. Fixing it properly
needs a feature this index does not have: measured 20–45 Hz power is 13.8 dB in
an awake paralysed volunteer and 14.2–15.7 dB under ketamine, so no rule built
on this one ratio can separate them. Real devices separate them with
subparameters that are not published.

**Cross-reference to D-24.** The gap is wider than this entry alone says. Nobody
has run the awake-paralysis experiment on a SedLine, and the BIS panel's map
between the two indices is anchored on Soehle 2010, whose PSI came from a
Hospira PSA 4000, the device the SedLine replaced. So neither the failure
modelled here nor the translation of it to a second panel has ever been
measured on the monitor this simulator imitates.

**What would change it.** A study of SedLine or PSi under awake paralysis, which
would replace the extrapolation with evidence and might well put the floor
somewhere else. A measured relationship between frontalis EMG and any index
would replace both constants. If Steve's review of the presets lowers the awake
beta and gamma amplitudes, option 3 arrives by the back door and the ceiling
should be re-examined rather than left stacked on top of it.

**Residual risk.** A resident could take away "paralysis makes the index read
low" as a fact about SedLine specifically, which nobody has shown. They could
also read the 47 as a threshold with some meaning, when it is one cohort's
lowest BIS values borrowed as a constant. Worse, they could infer the converse:
that a low index in a paralysed patient means nothing. It usually does mean
something; what the evidence says is that it cannot be relied on to exclude
awareness. The sharpest risk is the one in the paragraph above: here a paralysed
patient who is far too light still reads 47, so a resident who learns to watch
this number would not see them. The guide's known-failures list says so.
