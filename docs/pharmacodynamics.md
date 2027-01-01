# Drugs, age and events: parameters and sources

What `src/pharmacodynamics.js` does, where each number came from, and where it
is made up. For teaching only, not for clinical use.

## How to read the provenance tags

Every parameter in `src/drug-parameters.js` carries a `src` tag:

| tag | meaning |
| --- | --- |
| `measured` | reported in one of the papers below |
| `opinion` | expert opinion: Steve's teaching guide, a review, or a standard clinical reference value |
| `assumption` | a modelling choice, not measured, chosen to reproduce a described qualitative pattern |

Counting the tags: of the 54 parameters that set a band's response to a drug, 18
are `measured`, 3 are `opinion` and 33 are `assumption`. Over the whole file,
including kinetics, age, sensitivity and events, it is 27 measured, 11 opinion and
103 assumption. The caricature is mostly assumption held in place by a few measured
anchors. That ratio is the honest summary of this module.

## The one thing to know before trusting any of it

**The papers report power in dB relative to their own baseline, almost never in
absolute µV.** So nothing here fixes the absolute amplitude of the simulated
EEG. The one exception is Morisson 2026, which does print absolute awake band
power; see "An absolute amplitude anchor, at last" below for why it is not used
to retune the baseline. What is sourced is each drug's signature *relative to the awake baseline
and to the other drugs*. `AWAKE_BASELINE` is a single tunable scale: move it
and every trace moves together without any drug's signature changing. It is set
to the AWAKE preset in `src/states.js`, so the drug model and the preset states
start from the same picture.

That the two agree is reassuring rather than circular. The preset's
surgical-depth values, hand-set for teaching before this module existed, imply
+13.4 dB of slow power and +8.5 dB of alpha over its awake values. The figures
used here, taken from Akeju 2014, are +13 dB and +8 dB.

## What the model does

`createPharmacodynamics({ patient, doses, events }).at(t)` returns the params
object defined in `src/params.js`: per-band amplitude, centre frequency and
bandwidth, plus `background`, `spindle`, `suppression`, `emg` and `blink`.

1. Each drug gets a one-compartment effect-site model. `ce = 1` means *the
   exposure the source paper studied*, so the tabulated dB values apply as
   written at `ce = 1`.
2. `ce` becomes an effect `e` through a Hill function normalised so `e(1) = 1`,
   saturating at 2.
3. The GABAergic hypnotics (propofol and the volatiles) are summed in `ce`,
   which is MAC additivity, and share one blended band profile.
4. Ketamine, dexmedetomidine, opioid and nitrous oxide each add their own
   profile in dB of power, with one measured exception: ketamine *attenuates*
   the GABAergic slow / theta / alpha pattern rather than adding to it.
5. Events add a decaying noxious stimulus that raises beta and gamma, costs
   alpha, raises EMG and brings bursts back. Opioid blunts it.
6. Age scales amplitude down, costs alpha more than slow, lowers the alpha peak
   frequency, lowers the burst-suppression threshold and raises the
   age-adjusted MAC of a dialled volatile percentage.

## Parameter table

Band values are dB of power change against the awake baseline at `ce = 1`.
Positive is more power.

### Propofol

| parameter | value | src |
| --- | --- | --- |
| slow | +13.0 dB | measured |
| delta | +10.0 dB | assumption |
| theta | +2.0 dB | assumption |
| alpha | +8.0 dB | assumption |
| beta | −8.0 dB | assumption |
| gamma | −14.0 dB | assumption |
| alpha peak | 10.3 Hz | measured |
| reference bolus | 1.65 mg/kg | assumption |
| reference infusion | 100 µg/kg/min | assumption |
| redistribution half-life | 2.0 min, 85% of a bolus | assumption |
| effect-site half-life | 12 min | assumption |
| t½ke0 | 1.7 min | assumption |
| burst suppression | yes | measured |

Akeju 2014 Anesthesiology (propofol vs dexmedetomidine, n = 8 propofol,
abstract read) gives the alpha peak at ~11 Hz with power 1.1 ± 4.5 dB, and slow
power of 13.2 ± 2.4 dB in propofol general anesthesia against −2.5 ± 3.5 dB in
propofol sedation. Akeju 2014 Anesthesiology (sevoflurane vs propofol, n = 30,
full text read) gives the maintenance alpha peak at 10.3 ± 1.1 Hz with power
2.1 ± 4.3 dB and coherence 0.71 ± 0.1. The alpha *amplitude* figure above is an
assumption: the two papers' dB figures are against different baselines and
cannot be transferred.

The reference bolus is the dose that peaks at `ce = 1`, i.e. at reference
general anesthesia, **in a 50-year-old**. It was 2.0 mg/kg, which left an
ordinary elderly induction of 1.3 mg/kg peaking at 0.65 and reading an index in
the sixties where Morisson 2026 measured a lowest BIS of 42. With age now on
hypnotic potency (see Patient variables), 1.65 mg/kg is the value at which
2.2 mg/kg in a young adult and 1.3 mg/kg at 75 both land at reference depth.

A propofol bolus ends by redistribution, not by metabolism, and the model now
says so: 85% of a bolus leaves on a 2 min phase and the rest on the 12 min one.
With a single exponential the effect site peaked 5.6 min after the bolus and any
suppression it caused lasted five minutes; it now peaks at about 3 min and
suppresses for under three. The split and both half-lives are assumptions, from
the standard three-compartment account rather than a paper read here. Ketamine
(3 min, 60%), fentanyl (3 min, 70%) and dexmedetomidine (6 min, 50%) have the
same structure. Remifentanil does not: plasma esterases clear it as fast as
redistribution would, so its single 4 min exponential already is the fast
phase.

### Sevoflurane (and isoflurane, desflurane)

| parameter | value | src |
| --- | --- | --- |
| slow | +13.0 dB | measured |
| delta | +10.0 dB | assumption |
| theta | +7.0 dB | measured |
| alpha | +8.0 dB | assumption |
| beta | −7.0 dB | assumption (direction measured) |
| gamma | −13.0 dB | assumption |
| alpha peak | 9.2 Hz | measured |
| MAC at age 40 | 2.05 % (iso 1.17, des 6.6) | opinion |
| wash-in half-life | 2.0 min | assumption |
| t½ke0 | 1.91 min | **measured** |
| burst suppression | yes | measured |

Akeju 2014 Anesthesiology, n = 30 each, full text read: sevoflurane alpha peak
9.2 ± 0.84 Hz at 4.3 ± 3.5 dB against propofol's 10.3 ± 1.1 Hz at 2.1 ± 4.3 dB;
higher theta (4–8 Hz) and beta (12–25 Hz) power than propofol at similar slow
and alpha power; a theta coherence peak at 4.9 ± 0.6 Hz that propofol does not
show. That last point is the one Steve's guide makes about 1.0 MAC filling in
the gap between the bands.

**Why beta and gamma moved.** Those two entries were −4.0 and −11.0 dB, which
is 4 dB and 3 dB clear of propofol's. Only the ordering is measured, not the
gap, and a gap that size left a volatile alone reading about ten index points
lighter than propofol at the same effect-site exposure: 1.9% at age 50 read 58
and 1.5% in a 90-year-old read 59, where Morisson 2026 measured a mean BIS of
46.2 at 1.00 age-adjusted MAC in that age group. Narrowed to 1 dB, the same
doses read 48 and 50, and propofol at 100 µg/kg/min reads 49. The bulk of the
sevoflurane-versus-propofol difference now sits where it is actually measured,
in theta (+7 against +2 dB) and in the alpha peak frequency, not in a guessed
beta gap. Nothing tagged `measured` changed.

Olofsen 2002 Anesthesiology, n = 36, abstract read: sevoflurane t½ke0
1.91 ± 0.26 min from the 95% spectral edge, with C50 1.48 ± 0.12% and E_MIN
10.8 ± 0.6 Hz.

Isoflurane and desflurane are treated as sevoflurane with different wash-in
speeds. Akeju 2016 Clin Neurophysiol (GABAA, n = 10 and 9, abstract read) found
both produce large slow oscillations with coherent frontal alpha and theta, so
grouping them is justified; the small numeric differences between the three are
not.

### Ketamine

| parameter | value | src |
| --- | --- | --- |
| slow | +3.9 dB | measured |
| delta | +3.9 dB | measured |
| theta | +5.4 dB | measured |
| alpha | −5.0 dB | measured |
| beta | −5.7 dB | measured |
| gamma | +1.8 dB | measured |
| attenuation of the GABAergic pattern | ×0.45 at full effect | assumption (direction measured) |
| relief of burst suppression | ×0.5 at full effect | assumption |
| reference bolus | 1.5 mg/kg | measured (the range studied) |
| burst suppression | never | measured |

Akeju 2016 Clin Neurophysiol, n = 12, full text read. Peak median power
difference against the awake baseline during the "beta/gamma stable" pattern
that follows an induction dose: slow-delta +3.9 dB [3.0, 4.9] at 3.9 Hz, theta
+5.4 dB [4.4, 6.4] at 4.4 Hz, beta −5.7 dB [−6.5, −4.7] at 18.1 Hz, gamma
+1.8 dB [0.7, 2.8] at 39.5 Hz, with power reduced across 9.2–26.9 Hz, meaning no
alpha peak.

Two caveats worth teaching from:

- Ketamine's gamma is only **+1.8 dB above awake**. The striking thing on a
  spectrogram is not that ketamine's gamma is high in absolute terms but that it
  is high *compared with propofol or a volatile*, where gamma is far down. The
  model reproduces that ordering, and the tests assert it that way.
- **An adjunct dose used to move the index the wrong way, and no longer does.**
  Ketamine added to a steady volatile *lowered* the simulated index, from 52 to
  37 at 2.6% sevoflurane in a 50-year-old, where clinically a processed index
  rises. The measured table was not at fault. Two things in the code around it
  were. First, `gabaAttenuation` reduced the anaesthetic's slow, theta and alpha
  power but left its delta alone, although Akeju 2016 and Akeju 2014 both report
  slow and delta as one band: the split into two is this model's own, so
  attenuating one half of it and not the other was an artefact, and an adjunct
  dose piled its own +3.9 dB onto an untouched volatile delta. Second, the
  −5.7 dB in beta is measured against an *awake* baseline in a patient given
  ketamine alone; subtracting it from a volatile's already-reduced beta says the
  opposite of what the GABAA arm of the same paper reports, which is ketamine
  *producing* 13–40 Hz oscillations on top of isoflurane or desflurane. Both are
  now one rule: the attenuation applies to every band, and because the
  volatile's beta and gamma entries are negative, the same factor lifts them
  back towards awake. Measured after the change, on three seeds: 2.6%
  sevoflurane alone reads 39–41, and a 1.5 mg/kg adjunct bolus takes it to 60.
  Ketamine as the sole anaesthetic is unmoved at 88 against propofol's 36, so
  the ordering the tests and the teaching guide rely on is unchanged.
- The transient **gamma burst** pattern immediately after the bolus is larger
  (slow-delta +6.9 dB, gamma +7.5 dB) and alternates on a roughly 1 Hz cycle.
  This module does not reproduce it as a separate state. That is a real gap.

### Dexmedetomidine

| parameter | value | src |
| --- | --- | --- |
| slow | +8.0 dB | measured |
| delta | +7.0 dB | assumption |
| theta | +1.0 dB | assumption |
| alpha (spindle) | +6.0 dB | assumption, see below |
| beta | −8.0 dB | assumption |
| gamma | −12.0 dB | assumption |
| spindle peak | 13.0 Hz | measured |
| spindle fraction | 0.85 | measured |
| reference load / infusion | 1 µg/kg over 10 min / 0.7 µg/kg/h | measured (the regimen studied) |
| effect-site half-life | 100 min | assumption |
| burst suppression | never | measured |

Akeju 2014 Anesthesiology, n = 9 dexmedetomidine against n = 8 propofol, aged
18–36, abstract read: spindles with maximum power and coherence at about 13 Hz
(power −10.8 ± 3.6 dB, coherence 0.8 ± 0.08), against propofol's frontal alpha
at about 11 Hz (power 1.1 ± 4.5 dB). Slow power under dexmedetomidine was
−0.4 ± 3.1 dB against 13.2 ± 2.4 dB in propofol general anesthesia. That gap is
the quantitative form of the clinical point: the index reads low, but this is
not propofol-deep. Akeju 2018 Clin Neurophysiol (10 volunteers, abstract only,
the paper already in Steve's guide) reports that dexmedetomidine promotes stage
N3, which is why the pattern is treated as sleep-like.

**A tension worth knowing about.** Taken literally, those two figures put the
dexmedetomidine spindle about 12 dB below propofol's alpha in power. Carried
into this model, where propofol's alpha is +8 dB over awake, that would put the
spindle *below* the awake alpha, leaving no visible hump at all, which
contradicts every dexmedetomidine spectrogram including the ones in `eeg.docx`.
The two figures are not strictly comparable: different bands, and their
dexmedetomidine subjects were sedated rather than at a general-anesthetic depth.
This model follows the spectrograms, with a clear hump distinctly smaller than
propofol's alpha. So the spindle amplitude is tagged `assumption`, not
`measured`; only its frequency is measured.

Note on the kinetics: with a 100 min effect-site half-life, an unloaded
infusion needs over eight hours to reach its own steady state, so the
reference rate used to mean nothing at all inside a one-hour case. Every
intravenous drug now carries a `loadOverMin`, and an infusion is modelled as
coming with the loading dose that brings the effect site to the infusion's
plateau in about that many minutes: 10 for propofol, fentanyl and ketamine, 15
for dexmedetomidine, 5 for remifentanil. That is the plateau principle, and it
is how these infusions are actually started.

The load is a real dose inside the model rather than a reshaped curve, so the
steady state is unchanged (the reference rate still means ce = 1), stopping an
infusion still washes out at `tHalfElim`, and turning a running infusion up
loads only the difference. The numbers themselves are `assumption`: they are
how long a loaded infusion takes to settle clinically, not a fitted parameter.
Giving the loading dose explicitly as well, which the panel's Load button does,
runs deeper than the plateau on purpose, as it does in a real patient.

### Opioids

| parameter | value (fentanyl) | src |
| --- | --- | --- |
| slow | +8.0 dB | opinion |
| delta | +9.0 dB | measured |
| theta | +2.0 dB | assumption |
| alpha | −2.0 dB | assumption |
| beta | −6.0 dB | measured |
| gamma | −6.0 dB | assumption |
| reference bolus, fentanyl | 2 µg/kg | opinion (ordinary clinical dose) |
| reference bolus, remifentanil | 1 µg/kg | opinion (ordinary clinical dose) |
| EEG reference multiple | ×15 of that dose | measured for fentanyl, assumption for remifentanil |
| stimulus blunting | exp(−0.9 × effect) | assumption |
| burst suppression | never | measured |

Sebel 1981 Anesthesiology, n = 39 cardiac surgical patients, abstract read:
fentanyl 30–70 µg/kg produces "high-voltage slow delta waves", consistently, with
no awareness and no mention of burst suppression; nitrous oxide did not change
the EEG response to fentanyl. Stephan 1989 Anaesthesist (n = 20, abstract only,
in German) reports the same direction for high-dose sufentanil: fewer fast
waves, more delta.

**An opioid now carries two exposures, because one scale cannot serve both of
its actions.** Antinociception is close to full at the ordinary doses the
reference bolus and rate are set to; the slow-delta EEG signature needs about
fifteen times that, which is where Sebel 1981's 30 µg/kg sits. So an ordinary
dose blunts a noxious stimulus and barely moves a band, which is the clinical
picture. Olofsen 2002 supports that reading: remifentanil at 8 ng/ml raised the
sevoflurane C50 for spectral edge by 80% but did not change the C50 derived from
BIS.

Before this change there was one scale, set to the high-dose exposure, and
`pharmacodynamics.js` applied fentanyl's band table to *every* opioid. Since
remifentanil's reference bolus was a clinical 1 µg/kg, an ordinary remifentanil
bolus was handed the EEG of a 30 µg/kg fentanyl load: it dropped the index to 69
on its own, and to 24 on top of an elderly induction. Its own band table, meant
to be the weaker one, was dead code. Both opioids now use the same high-dose
table, because what is published is a class effect of mu agonism and the two are
roughly equipotent per microgram, and both reach it only at fifteen times a
clinical dose. The equipotency is an assumption. Blunting fell from exp(−1.6)
to exp(−0.9) in the same change: with a clinical reference dose, 1.6 would have
blunted four fifths of a laryngoscopy, where before the change no clinical dose
blunted anything at all.

### Nitrous oxide

Treated as near-silent on the frontal bands, with no alpha and no burst
suppression. Hight 2020 Can J Anaesth (review, abstract read) states that
nitrous oxide, like ketamine, is not associated with the alpha-spindle plus
slow-wave pattern; Sebel 1981 found it did not change the fentanyl EEG. All band
values are assumptions.

### Neuromuscular blocking drugs, and the muscle term in the index

Rocuronium, vecuronium, cisatracurium and suxamethonium have every band value
set to zero, tagged `opinion`: a quaternary ammonium compound does not cross the
blood-brain barrier in any clinically meaningful amount, so there is no cortical
effect to tabulate. The six zeros are a single shared object, `ZERO_BANDS`, so a
later edit cannot change all five drugs at once by accident.

What they do change is the recording. `block`, a Hill curve on the summed
effect-site exposure (`BLOCK.c50` 0.45, `BLOCK.hill` 3.5, both assumptions),
multiplies the `emg` and `blink` parameters and nothing else. `refBolus` is the
ordinary intubating dose for each drug, so `ce = 1` means an intubating dose at
its peak; `tHalfKe0` comes from the published time to maximum block at that dose
and `tHalfElim` from its clinical duration, both as single exponentials standing
in for a real NMB model, so both are tagged `assumption`.

Sugammadex is modelled as a reversal agent that removes the aminosteroids from
that sum and leaves suxamethonium and cisatracurium alone, which is worth
demonstrating once in teaching.

The index gained a second term for this work (`src/metrics.js`,
`NO_MUSCLE_CEILING` 47 and `MUSCLE_REF` 25, both hand-set). With no detected
muscle the index cannot read above 47 however fast the EEG is, and the limit
lifts as muscle returns. Measured on this branch, an awake 34-year-old given
0.6 mg/kg of rocuronium falls from 92 to 75 to 57 to 47 over about two and a
half minutes and returns to 91 within about a minute of 4 mg/kg of sugammadex,
against the two-stage fall that Schuller 2015 measured on BIS in the same
experiment, whose lowest values were 44 and 47. Our fall is one sigmoid and
theirs was a step to about 80, a plateau and then a sharp second drop; the shape
is a known mismatch, recorded in D-25 and in the guide. Measured 20–45 Hz power is unchanged by the block (13.9 vs
13.8 dB), which is the point: the number falls because of what the monitor does
with muscle, not because the cortex changed. No preset state moved. One drug
reading did: a propofol infusion at 100 µg/kg/min
reads 47 against 50 uncapped, because the ceiling applies to any muscle-free
recording and so bounds every paralysed patient, light or deep. See
docs/decisions.md D-25 for why the term is shaped as a ceiling rather than an
addition, why no monotone function avoids that bound, and what it cost.

`DRUGS.ketamine.emgFloor` (0.45 of the awake muscle level, assumption) exists
only because of this term. Ketamine preserves muscle tone, and without the floor
the ceiling would have read an unparalysed ketamine patient the way it reads a
paralysed awake one. It is the least defensible number added here. Vereecke 2006 (n = 42,
randomised to ketamine, rocuronium, both or neither under steady-state propofol
and remifentanil; full text read 2027-01-01) leaves the mechanism undecided
rather than refuting it. Rocuronium could not dampen the rise in response and
state entropy that ketamine produced, so ketamine's entropy effect is cortical
and survives paralysis. On BIS the study separates nothing: the one relevant
comparison found ketamine raising BIS less when rocuronium went with it, over
minutes 3 to 8 only. The floor is therefore unmeasured rather than contradicted,
and a paralysed ketamine patient still falls to 47 here, which stays a known
failure in the guide. See docs/decisions.md D-25 for the full reading. Dahaba 2004 (n = 30,
mivacurium at a stable BIS near 40, full text read 2027-01-01) is the direct
measurement behind the ceiling's level: fully paralysed patients at a plane
where the monitor registered no muscle still read 40 to 45, so a ceiling much
below that would contradict them. It is also
squeezed from both sides: too low and the ceiling drags the ketamine cases down,
too high and the muscle veto in the fast-activity detector
(`src/features.js`, `muscleRatio`) stops marking ketamine's fast activity,
because muscle above 50 Hz is exactly what that veto looks for. At 0.45 the
measured EMG is about 12–15%, ketamine alone reads 74–77 where it read 88–90
before this work, the adjunct dose reads 63 against 38 for the volatile alone,
and the fast-activity marker still fires. Paralyse a ketamine patient and the
index falls to 47 like anyone else's, which nobody has published.

## Patient variables

| parameter | value | src |
| --- | --- | --- |
| amplitude | ×10^(−0.0076 per year) from age 28 | measured |
| extra alpha loss | ×10^(−0.0039 per year) | assumption |
| alpha peak frequency | −0.019 Hz per year | assumption (direction measured) |
| suppression threshold | 1.35 at age 50, −0.0085 per year | assumption (direction measured) |
| age-adjusted MAC | ×10^(−0.00269 per year) from age 40 | assumption (direction measured) |
| IV hypnotic potency | ×10^(+0.0057 per year) from age 50 | assumption |
| sensitivity, ordinary | ×1.0 on hypnotic exposure | measured |
| sensitivity, vulnerable brain | ×1.15 | assumption (phenotype measured) |

The reference age is 50, matching the middle-aged adult the `src/states.js`
presets were hand-set for, so a 50-year-old gets no age correction. With the age
term the suppression threshold lands near 1.0 age-adjusted MAC at 90 years,
which is where Schwerin 2024 found the elderly suppressing, and above 1.5 in a
young adult.

### The elderly alpha dropout, measured

Measured 2026-12-27 on main at 8ac7515 by driving the signal chain, not by
reading the parameters: seeds 1, 7 and 13, the last 50 epochs of a 12-minute
run, 75 kg, no events, sevoflurane dialled to 1.0 age-adjusted MAC so that
exposure is matched across ages.

| age | alpha 8–13 Hz | alpha peak | delta 0.5–4 Hz | index |
| --- | --- | --- | --- | --- |
| 30 | 20.8 dB | 9.52 Hz | 24.4 dB | 52 |
| 60 | 13.6 dB | 8.95 Hz | 19.8 dB | 54 |
| 75 | 9.9 dB | 8.71 Hz | 17.5 dB | 55 |
| 90 | 5.9 dB | 8.22 Hz | 15.2 dB | 56 |

Propofol reproduces it once the infusion rate is divided by the potency factor
so that effect-site exposure matches (195, 139, 107 and 87 µg/kg/min): alpha
17.4, 8.9, 5.9 and 2.5 dB over the same four ages, peak 10.50 down to 9.52 Hz.
Those elderly propofol runs also carry 15 to 28% suppression at matched
exposure, which is the separate age term on the suppression threshold rather
than anything to do with alpha.

The arithmetic accounts for all of it. `ampLog10PerYear` at −0.0076 over the 60
years between 30 and 90 is an amplitude factor of 0.350, so −9.1 dB of power on
every band, which is the measured delta figure exactly.
`alphaExtraLog10PerYear` at −0.0039 takes alpha down by a further factor of
0.586, another −4.6 dB, for −13.7 dB in total; the remaining decibel or so is
the peak shift against the fixed band edges. Note that the reference age is 50,
so the span between a 30-year-old and a 90-year-old is 60 years and not 40,
which is an easy slip when checking these by hand.

What the measurement does **not** support is the textbook picture of an absent
alpha band. On the spectrogram's default −15 to +20 dB window the 90-year-old's
alpha peak still paints at about 54% of the palette, which is an obvious stripe.
Narrowing the lower limit to −5 dB makes it vanish while the 30-year-old keeps a
hot band, so part of what is taught as a property of the aged brain is a
property of the colour scale. The levers for matching the textbook picture would
be the display window or a steeper `alphaExtraLog10PerYear`, and the latter is
tagged assumption because Purdon 2015 gives the direction only, so it was
deliberately left alone: fitting an assumed slope to a figure would be fitting a
guess to a picture. The Teaching guide states the measured version and uses the
display window as the teaching point instead.

### Age on hypnotic potency

The same milligram per kilogram goes deeper in an old brain. This was the axis
the model was missing: age changed amplitude, alpha and the suppression
threshold but not potency, so a weight-based induction read the same depth at 30
and at 90. The anchor is dosing practice rather than a measured Ce50 ratio: an
induction bolus is 2–2.5 mg/kg of propofol in a young adult and 1–1.5 mg/kg over
70, which is a factor of about 1.7 for the same effect, and Morisson 2026's
1.31 mg/kg in a cohort of median age 76 reached a lowest BIS of 42 (38–48). The
rate above is set so both hold at once: ×1.44 at 75 and ×1.73 at 90 against the
50-year-old reference. Hence `assumption`. The standard account of elderly
propofol pharmacokinetics (a smaller central volume; Schnider 1998 and Schüttler
and Ihmsen 2000, from memory, **not read here**) says the direction is real and
partly kinetic rather than purely pharmacodynamic, which one potency term cannot
separate.

It applies only to the IV GABAergic hypnotics. A dialled volatile percentage
already becomes age-adjusted MAC, so applying this to it as well would count the
same correction twice.

### Sensitivity: a second axis, not more age

`patient.sensitivity` multiplies the effect-site exposure of the GABAergic
hypnotics, so a sensitive patient reacts to the dose they were given as if it
were a larger one, and depth and burst suppression move together.

Morisson 2026 Anesth Analg, n = 239 aged ≥ 70, post hoc analysis of the POEGEA
trial (NCT04825847), **full text read**. After a standardised propofol induction
of 1–1.5 mg/kg, 61/239 (25.5%) showed burst suppression on visually adjudicated
raw EEG. At an indistinguishable weight-based dose (1.31 [1.12–1.58] vs 1.28
[1.11–1.47] mg/kg, P = 0.414) they reached a lowest BIS of 34 (26–41) against 42
(38–48), P < 0.001, and over the whole case spent 28 (5–71) min with SR > 0
against 1 (0–4) min at comparable age-adjusted MAC (1.0 vs 1.04, P = 0.068) and
comparable mean BIS (46.2 vs 47.0, P = 0.096).

**Age did not differ between the groups**: 75 (73–80) against 76 (73–80),
P = 0.585. Above 70, age stops discriminating; the variation is between
patients. The age term is still right across the lifespan, but it is wrong to
read the 90-year-old case as suppressing *because* of age alone.

The phenotype and roughly how deep it goes are measured; the ×1.15 is not. It
was tuned by driving the real signal chain. A 1.3 mg/kg induction in a
75-year-old now reads, measured off the generated signal:

| | ordinary | vulnerable | Morisson 2026 |
| --- | --- | --- | --- |
| lowest index | 39 | 34 | 42 (38–48) vs 34 (26–41) |
| mean suppression ratio | 0 | 0.9% | 2.1% (0.0–9.2) |
| maximum suppression ratio | 0 | 5.9% | 2.6% (0.0–17.5) |
| time with SR > 0 | none | 166 s | 48 s (0–104) |

The multiplier was ×1.9 when the model had no age term on hypnotic potency,
because it was doing that job too: an ordinary 75-year-old then read 63 on this
induction instead of 42, so only a near-doubling could suppress anyone. With age
now on potency, what is left for this axis is 15%, which is also a more
plausible amount of between-patient variation than 90%.

One consequence of that is worth stating, because an earlier test asserted the
opposite: a sensitive *young* brain no longer suppresses where an ordinary old
one does not. The age term drops the threshold by 0.34 reference units over the
40 years to 90 and the multiplier is worth 15%, so age dominates by a wide
margin. That ordering is the honest one. Morisson 2026 found the phenotype
*within* a 70+ cohort; it did not find that being sensitive outweighs being old.

**What still does not match is the duration**: 166 s against their median 48 s
(0–104), above the quartile although inside the range their maxima imply.
Redistribution brought it down from five minutes; the rest is the toe of the
dose-response curve. The exposure stays just over the threshold for as long as
the bolus is near its peak, and nothing in a one-compartment effect site makes
that tip sharper.

**The calibration mismatch this paper exposed is now fixed.** Their ordinary
patient reached a lowest BIS of 42 on propofol 1–1.5 mg/kg with remifentanil
1 µg/kg; the model read 63 on propofol alone and 24 once the remifentanil bolus
was in, straddling the answer rather than hitting it. Both causes turned out to
be elsewhere than in the sensitivity axis: the opioid band table was being
applied to the wrong drug (see Opioids) and propofol potency had no age term.
With both fixed the model reads 39 to 42 on propofol alone, depending on the
window read, and about two points lower with the remifentanil bolus, and the integration test now asserts that both patients land
inside their measured interquartile ranges rather than merely differing.

A partly independent check fell out of the same change, **and it is weaker than
it first looked**. The 90-year-old integration case reads a mean index of 47.5
over its maintenance window at 1.6% sevoflurane, which is 1.06 age-adjusted MAC
at that age, against the 46.2 and 47.0 Morisson 2026 measured at 1.00 and 1.04
aaMAC in the same age group, and nothing was tuned for it. But that window also
carries about 8% suppression and the residue of a 1.0 mg/kg propofol induction
and 2 µg/kg of fentanyl. Re-measured on main at f1755a3, **sevoflurane alone at
the same age-adjusted MAC in the same patient read nearer 58**, and 1.8% in a
50-year-old read 60. So the agreement was between two multi-drug cases, not
between a volatile dose-response and theirs, and the volatile alone looked light
at 1 MAC. That gap has since been closed from the volatile's side rather than by
touching the index: see *Why beta and gamma moved* under Sevoflurane. Sevoflurane
alone now reads 46 at 1.6% in the 90-year-old and 48 at 1.9% in a 50-year-old,
so the dose-response and the integration case agree with each other as well as
with the paper. Their mean BIS is still a whole-case average that includes
opioid and suppression, so this remains a soft check rather than a clean one.

**What was deliberately not taken from this paper.** Its preoperative EEG
markers of the phenotype are real but weak and are not modelled: of 22 baseline
variables only alpha peak frequency (8.24 against 8.47 Hz, P = 0.004) and
theta left-right wPLI (0.07 against 0.09, P = 0.044) separated the groups, every
band power, the aperiodic exponent and six complexity measures were null, and the
EEG-only prediction model managed AUC 0.66 (0.57–0.74), worse than clinical
variables alone at 0.75 (0.68–0.81). Nor is the delirium association modelled:
16.4% against 2.2%, unadjusted OR 8.4 (2.3–38.4) on 14 events in total, which is
hypothesis-generating and not something a simulator should teach as a number.
This module takes only what the paper measured about the *intraoperative signal*.

Purdon 2015 BJA, n = 155 aged 18–90, **abstract only** (PubMed Central returns no
full text for it): power fell across all bands with age under both propofol and
sevoflurane, and 70–90 year olds showed oscillations "~2- to 3-fold smaller in
amplitude" than 18–38 year olds; alpha power fell more than slow power, alpha
coherence and peak frequency were lower, and older patients were more likely to
experience burst suppression. The 2.5-fold endpoint is measured. The linear-in-log
form between the two age groups, and every rate per year above, are assumptions
fitted to those two endpoints.

Schwerin 2024 Anesth Analg, n = 38,628, abstract only: the probability of any
burst suppression rose linearly with age, by 1.9–9.8% per year; age was the
single best predictor (AUROC 0.646 [0.638–0.654]); the volatile concentration
sufficient to produce it fell with age (sevoflurane rho = −0.71) while staying
near 1.0 age-adjusted MAC. The direction and the linearity are measured. The
coefficient here is not, because what that paper reports is a change in the
probability of an event, not a suppression ratio against dose.

Morisson 2026 prints the age-adjusted MAC formula it used, etSevo% ÷ (2.03 ×
10^(−0.00301 × (age − 40))), from a meta-regression it cites but which that copy
of the paper does not identify. Ours is 2.05 and −0.00269, the conventional −6%
per decade against their −6.7%. The two agree to 3.7% in MAC at age 90, so the
values here were left alone; their formula stands as a cross-check, not a
correction.

Nickalls and Mapleson 2003 BJA, abstract only: age-related iso-MAC charts for
isoflurane, sevoflurane and desflurane over ages 5–95, built on Mapleson's 1996
meta-analysis; their worked example is 1% isoflurane at 5 years against 0.25% at
95 years for the same total MAC. The exponential form used here, about −6.7% per
decade from an age-40 reference, is the one used clinically, but its coefficient
was not checked against the paper, so it is tagged as an assumption. The MAC-40
values (sevoflurane 2.05%, isoflurane 1.17%, desflurane 6.6%) are taken as given.

### The awake alpha peak now ages too

The alpha peak frequency shift used to apply only once a drug was on board; the
awake baseline sat at 10.0 Hz at every age. It now applies to the awake trace as
well, giving 9.5 Hz at age 76.

Morisson 2026 measured 8.47 Hz (8.22–9.24) awake, eyes closed, in a cohort of
median age 76, which is a full Hz lower than that. The slope was not steepened to
chase it, for two reasons: their montage is prefrontal and frontal (Fp1, Fp2, F7,
F8), where the posterior alpha rhythm is attenuated and a fitted alpha peak reads
low; and matching 8.47 Hz at 76 with any plausible slope would push the
anesthetised alpha peak to the bottom of the generator's alpha band in the
elderly. Treat their figure as a lower bound on a frontal montage, and ours as
unverified above age 70.

### An absolute amplitude anchor, at last

Morisson 2026 Table 2 prints absolute preoperative band power, median (IQR) in
µV², from 60 s of eyes-closed resting EEG on a four-channel frontal montage,
n = 239 aged ≥ 70: total 88.3 (44.9–238.5), delta 56.9 (26.4–195.7), theta 4.7
(2.5–12.2), alpha 3.5 (2.1–5.6), beta 5.5 (3.5–9.6), gamma 2.9 (1.7–6.9), with an
aperiodic exponent of 1.12 (0.69–1.47) and offset 0.76 (0.29–1.2).

Our `AWAKE_BASELINE` is in the same ballpark in total, about 62 µV² across the
bands at age 50 before the background and the age factor, against their 88.3. The
*shape* is not: 64% of their total power sits in delta, where ours has beta as
the largest band. `AWAKE_BASELINE` was deliberately **not** retuned from this,
because a frontal montage with eyes closed collects ocular drift and blink
transients in the 0.5–4 Hz band, which is exactly the artefact our own
integration notes describe below ("an awake blink swamps measured delta"). Their
delta figure plausibly measures the same artefact. The number to come back to if
anyone ever wants to fix the absolute scale is the total, not the delta.

**Known over-extension:** the amplitude factor is applied to the awake trace as
well, although Purdon measured it only under anesthesia. Awake EEG power does
fall with age, but not necessarily by the same factor, so the awake end of an
elderly case is the least defensible part of the model.

Weight is accepted and stored but does not affect the EEG: all doses are already
per kilogram. Sex, ASA and comorbidity are not modelled.

## Events

| event | stimulus | decay | EMG | src |
| --- | --- | --- | --- | --- |
| induction | 0 | — | 0 | marker only |
| laryngoscopy | 1.0 | 45 s | 0.3 | opinion |
| intubation | 1.0 | 60 s | 0.3 | opinion |
| incision | 0.9 | 120 s | 0.2 | opinion |
| retraction | 0.7 | 180 s | 0.15 | assumption |
| closure | 0.2 | 240 s | 0.05 | assumption |
| extubation | 0.8 | 60 s | 0.5 | opinion |
| emergence | 0 | — | 0 | marker only |

Emergence is not an event in the model's sense. It is what happens when the
drugs are turned off, which is the correct way round and lets a resident see
that turning the vaporiser down is what produces it.

There is no trial giving band amplitudes before and after skin incision at a
fixed anesthetic depth, so every number in this table is opinion or assumption.
The one quantitative anchor is Ebensperger 2025 BJA (n = 14,770, abstract only):
episodes of RE−SE ≥ 10, the Entropy module's arousal marker, became both more
frequent and longer with increasing age. Arousal is real, measurable and
age-related; its size in µV is not sourced here.

## Combined drugs: read this before trusting the 90-year-old case

This is the thinnest part of the model, and it is exactly the part the case that
motivated it depends on.

- **Measured.** Akeju 2016 Clin Neurophysiol (GABAA): adding ketamine to
  isoflurane (n = 10) or desflurane (n = 9), retrospective, abstract read.
  Ketamine produced beta/gamma (13–40 Hz) oscillations and "significantly
  reduced" the volatile's slow, theta and alpha power. The *direction* of the
  interaction is measured. Its *size* is not, so the ×0.45 attenuation at full
  ketamine effect is an assumption.
- **Assumed.** Everything else about co-administration. Band effects from
  different mechanisms are summed in log power, which is a modelling convenience
  with no evidence behind it. In particular there is nothing published that this
  module draws on for dexmedetomidine combined with a volatile, for ketamine
  combined with dexmedetomidine, or for all three together, which is the test
  case. The simulated picture there is a plausible composition of three
  separately measured signatures, not a reproduction of any recording.
- **Also assumed.** That ketamine relieves burst suppression, and that a noxious
  stimulus does. Both are mechanistically reasonable and clinically familiar;
  neither is quantified here.

Teach the combined case as "here is what the three signatures would look like if
they simply added, and here is the one place we know they do not".

## What the signal chain adds, and what it hides

`test/pharmacodynamics-integration.test.js` drives the real generator, windows
and PSD with this model and asserts only on measured quantities from
`sim.epochs`: the measured spectra, the measured index and the measured
suppression ratio. So it checks that each signature survives being turned into a
signal and measured back, which the parameter-level tests cannot. Three things
came out of writing it that are worth knowing before reading any number off the
simulated monitor, and all three have clinical counterparts.

1. **An awake blink swamps measured delta.** The awake 0.5-4 Hz power is
   dominated by blink transients, and the artifact flag only catches the large
   ones, so the floor moves with how many blinks fall in the window. Comparing
   "measured delta under opioid" against "measured delta awake" gives a ratio
   near 1 even when the delta band amplitude has quadrupled. The tests compare
   against ketamine instead, which is also unconscious and does not blink.
2. **Below about 4 Hz the 1/f background contributes more than the slow band.**
   Two cases can differ in measured 0.5-4 Hz power mainly because they differ in
   background, not in slow waves. Comparisons of slow power are therefore made
   within one spectrum, not between cases.
3. **A 90-year-old does not make measurable gamma.** Ketamine's measured gamma
   gain is +1.8 dB at a full induction dose. At an adjunct dose on top of a
   volatile, in a patient whose whole trace is a third of the amplitude, it
   disappears under the 30-45 Hz noise floor. The gamma signature residents are
   taught comes from an induction dose in a younger patient. What is still
   measurable in the elderly combined case is the fall in alpha and in
   suppression, so those are what the test asserts.

The last one is also the honest answer to "will the index be fooled the way it is
in life": yes for ketamine at induction doses, and yes for dexmedetomidine, both
of which the integration tests check directly on the measured index. For small
adjunct doses in an old patient, the index moves less than the textbook picture
suggests, because there is less signal to move.

## Other known limitations

- One effect compartment per drug, fed by a single exponential. There is no
  context-sensitive accumulation: an hour of propofol washes out as fast as five
  minutes of it.
- No drug sets the phase-amplitude coupling. Purdon 2013 PNAS (n = 10 volunteers, abstract
  read) showed that the relationship between the slow-wave phase and the alpha
  amplitude *reverses* between deep unconsciousness and the transitions in and
  out of it, and that the transitional pattern predicted recovery of
  consciousness. That is a real emergence signature this module does not produce.
  The generator can make both patterns through `coupling` (0 by default), which
  only the switch in the wave panel and the close-up examples set. Its strength
  is hand-set. The pattern tracks depth, and is not a marker of a vulnerable
  brain by itself: in Gutiérrez 2021 (retrospective, n = 35 older patients,
  abstract read, [10.1213/ANE.0000000000005262](https://doi.org/10.1213/ANE.0000000000005262))
  the 12 with low cognitive scores had a *stronger* peak-max pattern at the same
  age-adjusted MAC, which the authors read as a possible relative overdose.
- No gamma burst state for ketamine, as above.
- No hypothermia, hypotension, hypoglycaemia, cerebral ischaemia or seizure,
  all of which change the intraoperative EEG and some of which cause burst
  suppression (Steve's guide lists hypothermia and low cerebral blood flow).
- No index. Deliberately: the simulator measures its own index from the
  generated signal, so that ketamine reading high and dexmedetomidine reading low
  emerge from the bands rather than being asserted.

## References

All looked up through PubMed. "Full text read" means the PubMed Central full
text; "abstract read" means only the abstract was available or read.

1. Purdon PL et al. Electroencephalogram signatures of loss and recovery of
   consciousness from propofol. *Proc Natl Acad Sci U S A* 2013;110:E1142-51.
   n = 10 volunteers, high-density EEG, gradual induction and emergence.
   Abstract read. [10.1073/pnas.1221180110](https://doi.org/10.1073/pnas.1221180110)
2. Akeju O et al. A comparison of propofol- and dexmedetomidine-induced
   electroencephalogram dynamics using spectral and coherence analysis.
   *Anesthesiology* 2014;121:978-89. n = 9 dexmedetomidine, n = 8 propofol,
   healthy volunteers aged 18-36. Abstract read.
   [10.1097/ALN.0000000000000419](https://doi.org/10.1097/ALN.0000000000000419)
3. Akeju O et al. Effects of sevoflurane and propofol on frontal
   electroencephalogram power and coherence. *Anesthesiology* 2014;121:990-8.
   n = 30 each, age- and sex-matched, routine surgery. Full text read.
   [10.1097/ALN.0000000000000436](https://doi.org/10.1097/ALN.0000000000000436)
4. Purdon PL et al. The Ageing Brain: age-dependent changes in the
   electroencephalogram during propofol and sevoflurane general anaesthesia.
   *Br J Anaesth* 2015;115(Suppl 1):i46-57. n = 155 aged 18-90 (60 propofol,
   95 sevoflurane). Abstract only; PubMed Central serves no full text.
   [10.1093/bja/aev213](https://doi.org/10.1093/bja/aev213)
5. Akeju O et al. Electroencephalogram signatures of ketamine
   anesthesia-induced unconsciousness. *Clin Neurophysiol* 2016;127:2414-22.
   n = 12, retrospective. Full text read.
   [10.1016/j.clinph.2016.03.005](https://doi.org/10.1016/j.clinph.2016.03.005)
6. Akeju O et al. GABAA circuit mechanisms are associated with ether
   anesthesia-induced unconsciousness. *Clin Neurophysiol* 2016;127:2472-81.
   Isoflurane vs isoflurane/ketamine (n = 10 each) and desflurane vs
   desflurane/ketamine (n = 9 each), retrospective. Abstract read.
   [10.1016/j.clinph.2016.02.012](https://doi.org/10.1016/j.clinph.2016.02.012)
7. Schwerin S et al. Impact of age on the occurrence of processed
   electroencephalographic burst suppression. *Anesth Analg* 2024;139:1027-37.
   n = 38,628 adults, single centre, retrospective. Abstract read.
   [10.1213/ANE.0000000000007143](https://doi.org/10.1213/ANE.0000000000007143)
8. Ebensperger M et al. Impact of age on the reliability of GE Entropy module
   indices for guidance of maintenance of anaesthesia in adult patients.
   *Br J Anaesth* 2025;134:1077-87. n = 14,770 adults aged 18-90,
   retrospective. Abstract read.
   [10.1016/j.bja.2024.11.050](https://doi.org/10.1016/j.bja.2024.11.050)
9. Olofsen E, Sleigh JW, Dahan A. The influence of remifentanil on the dynamic
   relationship between sevoflurane and surrogate anesthetic effect measures
   derived from the EEG. *Anesthesiology* 2002;96:555-64. n = 36, four
   remifentanil target concentrations, NONMEM population model. Abstract read.
   [10.1097/00000542-200203000-00009](https://doi.org/10.1097/00000542-200203000-00009)
10. Sebel PS et al. Effects of high-dose fentanyl anesthesia on the
    electroencephalogram. *Anesthesiology* 1981;55:203-11. n = 39 cardiac
    surgical patients, fentanyl 30-70 µg/kg. Abstract read.
    [10.1097/00000542-198109000-00004](https://doi.org/10.1097/00000542-198109000-00004)
11. Stephan H et al. The effect of sufentanil in high doses on hemodynamics and
    electroencephalography activity in coronary patients. *Anaesthesist*
    1989;38:510-8. n = 20, two dose groups. German; English abstract only.
    PMID 2531557.
12. Nickalls RWD, Mapleson WW. Age-related iso-MAC charts for isoflurane,
    sevoflurane and desflurane in man. *Br J Anaesth* 2003;91:170-4. Charts
    derived from Mapleson's 1996 meta-analysis. Abstract read.
    [10.1093/bja/aeg132](https://doi.org/10.1093/bja/aeg132)
13. Hight DF, Kaiser HA, Sleigh JW, Avidan MS. An updated introduction to
    electroencephalogram-based brain monitoring during intended general
    anesthesia. *Can J Anaesth* 2020;67:1858-78. Review, not primary data.
    Abstract read.
    [10.1007/s12630-020-01820-3](https://doi.org/10.1007/s12630-020-01820-3)
14. Akeju O et al. Dexmedetomidine promotes biomimetic non-rapid eye movement
    stage 3 sleep in humans: a pilot study. *Clin Neurophysiol*
    2018;129:69-78. 10 volunteers. Cited from Steve's guide; abstract only.
    [10.1016/j.clinph.2017.10.005](https://doi.org/10.1016/j.clinph.2017.10.005)

15. Morisson L et al. Postinduction burst suppression and preoperative
    electroencephalogram markers of a vulnerable brain phenotype in elderly
    surgical patients. *Anesth Analg* 2026, publish ahead of print 21 December.
    n = 239 aged ≥ 70, post hoc analysis of the POEGEA randomised trial
    (NCT04825847), single centre. Exploratory: no power calculation, no
    multiplicity correction, no external validation, and with 14 delirium events
    no multivariable adjustment was possible. Full text read, from the copy in
    the project files; its own reference list was truncated in that copy, so the
    MAC meta-regression it cites is not identified here.
    [10.1213/ANE.0000000000008494](https://doi.org/10.1213/ANE.0000000000008494)

Reference metadata retrieved from PubMed, except reference 15, which was read
from the PDF Steve added to the project files.

Not cited as evidence, but used for the qualitative patterns the model is shaped
to reproduce: Steve's own anesthesia guide (`eeg.docx`), whose band table, drug
signatures, age note and spectrogram descriptions this module follows.
