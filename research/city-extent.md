# How far Rome was built up, and the state of its wall, 133 BCE to 14 CE

What the evidence says about where the city was dense, where it was not, and how that changed;
how the generated city (`pipeline/src/rome/`) compares; and what to correct. It covers generated
ground only: recorded buildings have their own files.

These are leads, not records. Anything copied into `data/` follows [README.md](README.md).

Marks: **attested** = a source says it; **inferred** = our reading of it; **guess** = no source, a
number the model needs. No source gives a density or a share for any quarter in any year, so every
percentage below is a guess whose _direction_ is sourced.

## In short

1. **There was no clean edge.** By Augustus the city ran out past the wall along some sides, and the
   wall was hard to find for the buildings round it. In 133 BCE the evidence for this is thin.
2. **The spread was lopsided.** Emporium and southern Campus: heavily built. South-east of the Porta
   Esquilina: houses and gardens, mostly Augustan. North and east: tombs, gardens and fields.
3. **Inside was uneven too.** Subura, Cispian and the valleys were packed; the Quirinal and Viminal
   had large areas that were not.
4. **A density setting has to be met, not only given.** A share of tries, or of open ground, can be
   missed with nothing to show it, so the model fills to a share of roofs and checks it (below).

## The model, measured

From `build/rome/model.bin`: ground under generated roofs, as a share of all the ground there.
Recorded monuments are not counted.

| Measure                                                | 133    | 80     | 50     | 27     | 14 CE   |
| ------------------------------------------------------ | ------ | ------ | ------ | ------ | ------- |
| Subura, roofed                                         | 62%    | 62%    | 61%    | 61%    | 56%     |
| Quirinal north, roofed                                 | 36%    | 38%    | 41%    | 36%    | 39%     |
| Viminal, roofed                                        | 36%    | 37%    | 40%    | 42%    | 45%     |
| Viminal's crest, Little Aventine, roofed               | 31%    | 33%    | 35%    | 37%    | 39–40%  |
| Caelian, Quirinal south, roofed                        | 42%    | 44%    | 46%    | 49%    | 51%     |
| Caelian, east of the gate, roofed                      | 1%     | 1%     | 1%     | 3%     | 37%     |
| Emporium, roofed                                       | 2.1 ha | 5.1 ha | 9.0 ha | 9.8 ha | 10.2 ha |
| Wall's whole length with a building within 6 m, inside | 50%    | 51%    | 63%    | 63%    | 66%     |
| The same, outside                                      | 0%     | 0%     | 9%     | 18%    | 33%     |

- The Quirinal's north dips by 27 because later gardens take houses there; its share is met on the
  ground they leave.
- The wall's rows are of its whole length, the agger with it. The shares below are of the part each
  face's curve is for.
- The build stops if a curve in `extent.ts` is missed by more than three points.
- `Profile.open` in `areas.ts` only holds back building behind the street fronts, which alone roof some
  three fifths of the ground. It cannot make a quarter loose.

## The wall

| When           | What is known                                                                                                                                                                                                                                                                                                                          | Grade                       |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| 87 BCE         | "fortified the city with trenches, repaired the walls, and planted engines on them" (Appian, BC 1.66). A working defence                                                                                                                                                                                                               | attested                    |
| 88 BCE         | Houses close inside the Porta Esquilina: Sulla's men were pelted "from the roofs" (Appian, BC 1.58)                                                                                                                                                                                                                                    | attested                    |
| 30s BCE        | People stroll "aggere in aprico", on the sunny agger (Horace, Sat. 1.8.15). The bank is open ground, and a walk                                                                                                                                                                                                                        | attested                    |
| c. 40–30 BCE   | Maecenas's hall cuts the wall. Häuber finds about 150 m of wall dismantled south-west of its axis (Digital Augustan Rome, Domus: Horti Maecenatis 1); why and exactly when is argued (Muri: Oppius)                                                                                                                                    | attested gap, inferred date |
| c. 25 BCE      | On the inner face buildings "nunc volgo etiam coniungunt", are now commonly even joined to it (Livy 1.44.4)                                                                                                                                                                                                                            | attested                    |
| c. 7 BCE       | The wall is "hard to be discovered by reason of the buildings that surround it in many places", yet "preserves in several parts of it some traces of its ancient structure" (Dionysius 4.13.5)                                                                                                                                         | attested                    |
| 27 BCE on      | Piazza Fanti, about 260 m north of the Porta Esquilina: a row of rooms in net-faced concrete "a ridosso del lato esterno delle mura", hard against the outer face, opening on a porticoed space (SITAR 13926, dated 27 BCE–138 CE); beside it more rooms outside the wall with a drain along it (SITAR 2784, 2785, dated 25 BCE–50 CE) | attested                    |
| Late 1st c. CE | The agger is still Rome's eastern bound, and a wonder (Pliny, NH 3.67)                                                                                                                                                                                                                                                                 | attested                    |

What follows from it:

- **Whole and manned to 82 BCE.** Nothing supports a ruinous wall before then.
- **The ditch filled in stretches, not all at once.** The buildings at Piazza Fanti stand where it
  ran, so it was filled there by Augustus' time. Elsewhere on the agger no filling is dated to the
  window, and Pliny and Strabo (5.3.7) still describe the earthwork.
- **"In many places" is not everywhere.** Over cliffs there was no room outside. Contact belongs near
  gates, on gentle ground and at Piazza Fanti.
- Not known: which other stretches were hidden, how much of the parapet was left, who took the stone.
  SITAR 4869 and 20396 are walls built against the wall by the Porta Viminalis, undated: not evidence
  for the window.

## Inside the wall

| Quarter                     | Evidence                                                                                                                            | Reading                           |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Subura, Argiletum, Velabrum | Crowded in every source                                                                                                             | Dense throughout                  |
| Cispian, Oppian             | "It is likely that dense housing already covered the entire Cispian up to the Servian Wall" (Digital Augustan Rome)                 | Dense throughout                  |
| Quirinal, Viminal           | "large intramural areas of both the Quirinal and Viminal were free of dense urban development" (Digital Augustan Rome, Continentia) | Looser: large houses in gardens   |
| Viminal, crest              | "Little development is attested atop this small, narrow tongue of land" (Viminalis, Collis)                                         | Loosest                           |
| Viminal, south-east slope   | Atrium houses side by side on terraces, mid-1st century BCE (Bruzzesi, pp. 72–74)                                                   | Built up, with big houses         |
| Quirinal, south             | Atticus's house, whose charm was its trees (Nepos, Att. 13)                                                                         | Houses in gardens                 |
| Caelian                     | "moderately built up by the early 1st c. A.D."; density "a speculative exercise" (Caelius Mons)                                     | Between the two                   |
| Little Aventine             | Nothing found for the window                                                                                                        | Guess: loose, far from the centre |

- **Few finds do not mean empty ground.** The late Republican remains of the Quirinal and Viminal were
  "quasi completamente cancellata", almost wholly erased, by later building (Bruzzesi, p. 74). So the
  correction is to looser housing, not to fields.
- **Growth inside has no dated curve.** Vitruvius (2.8.17) has the city build upward because it had
  run out of ground, which fits a full centre. That the loose hills filled a little over the window is
  inferred. No source supports changing storeys by year.

## Outside the wall

Pieces of dwellings, shops and stores in SITAR by the year they are dated from. These are pieces, not
buildings, many with very broad dates, and they show where people have dug.

| Zone               | Before 133 | 133–81 | 80–28 | 27 BCE–14 CE | Tombs before 14 CE |
| ------------------ | ---------- | ------ | ----- | ------------ | ------------------ |
| Esquiline, outside | 12         | 6      | 6     | 18           | 47                 |
| Pincian valley     | 5          | 2      | 1     | 2            | 1                  |
| Emporium           | 4          | 1      | 1     | 5            | 0                  |
| Caelian, outside   | 2          | 0      | 0     | 6            | 1                  |
| Transtiberim       | 1          | 1      | 0     | 3            | 0                  |
| Appia, first mile  | 0          | 0      | 0     | 0            | 54                 |
| Castro Pretorio    | 1          | 0      | 0     | 0            | 0                  |

- **Emporium: full by Augustus.** Its warehouses "were extensively built through the first half
  of the 1st c. B.C.", and by Augustus "the entire area must already have … been developed into a vast
  industrial and commercial zone" (Digital Augustan Rome, Emporium). Grade: strong.
- **South-east of the Porta Esquilina: thin until late.** Cicero sets a murder in sandpits
  outside the gate (Pro Cluentio 37), and SITAR has pozzolana quarries there worked to about 50 BCE
  (3335, 13374). Houses exist from the 2nd century, but the jump is Augustan: one is "il primo
  intervento di edilizia residenziale nell'area" (2945).
- **Caelian, east of the gate: open until Augustus.** A row of shops over 40 m long and a house line an
  Augustan street some 370 m out (Digital Augustan Rome, Caelius Mons: Building 5). The strip along the road should fill from 27 BCE.
- **Appia: leave it.** The vicus Sulpicius and the shops flooded in 54 BCE (Cicero, QF 3.7.1) are in
  the texts, but SITAR has no dated dwelling or shop there before 14 CE and many tombs. Nothing
  supports more houses than the model has.
- **North and east: leave them green.** The city "had not expanded massively beyond the Servian Wall"
  there (Continentia). The praetor's stones of the early 1st century BCE kept the ground clear.
- **Southern Campus, Transtiberim, Pincian valley: leave them.** The model already follows the evidence.
- **No even ring.** The sprawl was "certainly less evenly distributed" than the Berlin model shows.

## What the model is held to

Shares are guesses, set in `pipeline/src/rome/extent.ts` and `GROWN` in `model.ts`.

| #   | Change                                                                                            | 133   | 80    | 50    | 27      | 14 CE       | Where                   |
| --- | ------------------------------------------------------------------------------------------------- | ----- | ----- | ----- | ------- | ----------- | ----------------------- |
| 1   | Emporium: whole blocks along streets, trodden ground; share of the roofs its blocks have room for | 20%   | 50%   | 87%   | 95%     | 100%        | `HORREA`, `GROWN.areas` |
| 2   | Quirinal north, Viminal: houses in gardens; roofed                                                | 35%   | 37%   | 40%   | 42%     | 45%         | `LOOSE`                 |
| 3   | Viminal crest, Little Aventine; roofed                                                            | 30%   | 32%   | 34%   | 36%     | 38%         | `LOOSE`                 |
| 4   | Caelian, Quirinal south; roofed                                                                   | 42%   | 44%   | 46%   | 48%     | 50%         | `LOOSE`                 |
| 5   | Houses joined to the wall's inner face, off the agger; share of its length                        | 15%   | 15%   | 35%   | 60%     | 70%         | `AGAINST_WALL`          |
| 6   | Houses against the outer face, near gates on gentle ground; share of that length                  | 0     | 0     | 10%   | 25%     | 55%         | `AGAINST_WALL`          |
| 7   | Piazza Fanti: ditch filled and built on, Porta Esquilina to 280 m north                           | open  | open  | open  | filling | built       | `FANTI`                 |
| 8   | Wall by Maecenas's hall: 150 m gap, from 39                                                       | whole | whole | whole | gone    | gone        | `BREACHES`              |
| 9   | Parapet and battlements: whole to 82, then failing in stretches                                   | whole | whole | worn  | broken  | mostly gone | `WALL_DECAY`            |
| 10  | South-east of the Porta Esquilina; share of plots                                                 | 10%   | 15%   | 20%   | 30%     | 55%         | `GROWN`                 |
| 11  | Caelian, east of the Porta Caelimontana; roofed                                                   | 0     | 0     | 0     | 0       | 35%         | `LOOSE`                 |

Best supported: 1, 5, 7, 10 and 11. Most guessed: 3 and 9, whose dates no source gives.

- Dense quarters stay full, so the contrast comes from loosening the hills.
- A house once built stays, but for one whose ground a later monument or garden takes.
- 1: two fifths of the Emporium's whole 63 ha cannot be roofed. The river, the roads, the Porticus
  Aemilia and the Horrea Galbana take too much of it, and a full grid comes to about a sixth.
- 11: the shops and the house by them (Building 5) lie 78 m inside the wall as SITAR draws it, and
  "well outside" it by Digital Augustan Rome. The dates hold on either course, so the ground itself is
  kept open until 27 BCE.

## Still open

- G. Caruso and R. Volpe, "Mura serviane in piazza Manfredo Fanti", _Archeologia Laziale_ XII, pp.
  185–191: the excavation report for correction 7. Not read; no open copy found.
- Digital Augustan Rome's entries for the Quirinal, Oppian, Esquiliae and Agger are blank online.
- Where the wall ran over the Caelian. SITAR's course and Digital Augustan Rome's differ by at least 78 m
  there (11), and neither has remains.
- The model's circuit encloses about 367 ha by this measurement, against the published 426–427 ha. The
  inland line by the river accounts for some of it; the rest is unexplained.

## Sources read

- Digital Augustan Rome, `https://www.digitalaugustanrome.org/records/<slug>/`: `continentia`,
  `emporium`, `caelius-mons`, `caelius-mons-building-5`, `viminalis-collis`, `cispius-mons`,
  `muri-oppius`, `domus-horti-maecenatis-1`, `vicus-sulpicius`.
- SITAR, the WFS that `pipeline/src/rome/sitar.ts` uses; numbers are `codice_pa`.
- Dionysius 4.13, Strabo 5.3.7, Appian BC 1, Vitruvius 2.8: LacusCurtius. Livy 1.44, Horace Sat. 1.8,
  Cicero Cluent. 37: The Latin Library. Pliny NH 3.67: ToposText.
- M. Bruzzesi, _Il Quirinale nei primi due secoli dell'Impero_ (thesis, Bologna),
  `https://amsdottorato.unibo.it/id/eprint/6070/1/Bruzzesi_Marco_tesi.pdf`.
- M. Mandich, "Ancient City, Universal Growth?", _Frontiers in Digital Humanities_ 6 (2019),
  `https://www.frontiersin.org/articles/10.3389/fdigh.2019.00018/full`.
