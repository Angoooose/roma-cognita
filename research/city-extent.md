# How far Rome was built up, and the state of its wall, 133 BCE to 14 CE

What the evidence says about where the city was dense, where it was not, and how that changed;
how the generated city (`pipeline/src/rome/`) compares; and what to correct. It covers generated
ground only: recorded buildings have their own files.

These are leads, not records. Anything copied into `data/` follows [README.md](README.md).

Marks: **attested** = a source says it; **inferred** = our reading of it; **guess** = no source, a
number the model needs. No source gives a density or a share for any quarter in any year, so every
percentage below is a guess whose _direction_ is sourced.

## In short

1. **There was no clean edge.** By Augustus the city had outgrown the wall. Its suburbs were "many and
   large", nobody could tell by looking where it ended, and the wall was hard to find for the
   buildings round it (Dionysius 4.13.3–5). In 133 BCE the evidence for this is thin.
2. **The spread was lopsided.** Emporium and southern Campus: heavily built. South-east of the Porta
   Esquilina: houses and gardens, mostly Augustan. North and east: tombs, gardens and fields.
3. **Inside was uneven too.** Subura, Cispian and the valleys were packed; the Quirinal and Viminal
   had large areas that were not.
4. **A density setting has to be met, not only given.** A share of tries, or of open ground, can be
   missed with nothing to show it, so the model fills to a share of roofs and checks it (below).

## The model, measured

From `build/rome/model.bin`: ground under generated roofs, as a share of all the ground there.
Recorded monuments are not counted.

| Measure                                                | 133      | 80       | 50       | 27       | 14 CE    |
| ------------------------------------------------------ | -------- | -------- | -------- | -------- | -------- |
| Subura, roofed                                         | 62%      | 62%      | 61%      | 61%      | 56%      |
| Quirinal north, roofed                                 | 36%      | 38%      | 41%      | 36%      | 39%      |
| Viminal, roofed                                        | 36%      | 37%      | 40%      | 42%      | 45%      |
| Viminal's crest, Little Aventine, roofed               | 31%      | 33%      | 35%      | 37%      | 39–40%   |
| Caelian, Quirinal south, roofed                        | 42%      | 44%      | 46%      | 49%      | 51%      |
| Caelian, east of the gate, roofed                      | 1%       | 1%       | 1%       | 3%       | 37%      |
| Emporium, roofed                                       | 2.7 ha   | 6.7 ha   | 11.6 ha  | 12.6 ha  | 13.3 ha  |
| All generated roofs outside the wall                   | c. 13 ha | c. 22 ha | c. 30 ha | c. 33 ha | c. 43 ha |
| Wall's whole length with a building within 6 m, inside | 48%      | 48%      | 61%      | 62%      | 65%      |
| The same, outside                                      | 0%       | 0%       | 8%       | 16%      | 32%      |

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

What the texts say of the whole city:

- **Dionysius 4.13.3–4, about 7 BCE.** The inhabited places round the city are "many and large", "unprotected
  and without walls". Judging Rome's size by them misleads, "so closely is the city connected with
  the country, giving the beholder the impression of a city stretching out indefinitely". Attested.
- **The law.** The Tabula Heracleensis, probably of Caesar's time, covers Rome and the ground within a mile
  of it "ubei continente habitabitur", where there is continuous habitation; the lex Quinctia of 9 BCE has
  the places and buildings "urbi continentia" (Digital Augustan Rome, Continentia). Attested. It shows
  there was such ground, not where.
- **Pliny, NH 3.67, of 73 CE or after.** Its spreading roofs had "added many cities". After the window.
- **How deep the buildings stood is not said anywhere.** On the agger, Middleton (_Encyclopædia
  Britannica_, 9th ed., vol. 20, p. 814) has houses with the wall for their back and "another row" that
  "seems to have faced the road" along the ditch's edge, "thus forming a long street". He puts the
  ditch's filling "probably in the time of Augustus"; the houses may be later, for the stucco on the
  wall is Hadrian's.
- **The east filled late.** Tombs, groves, gardens and sandpits, then great estates; houses spread there
  mostly in the 1st and 2nd centuries CE (Mandich 2019).
- **What is dug at the three southern gates.** SITAR has no dwelling there dated within the window. Outside
  the Porta Caelimontana a two-storey block with mosaic floors (4608) and a wall in net-faced concrete (4611)
  are dated only 509 BCE – 476 CE; outside the Raudusculana two pieces of brick wall are 27 BCE – 476 CE (4111);
  outside the Naevia, brick walls have no date (6032). These neither show suburbs then nor rule them out.
- **Blank is not empty.** Digital Augustan Rome leaves white, for want of evidence, the north-west slope of
  the Quirinal, the south-east ridges of the Caelian and Aventine, and the ground south of the
  Emporium, where work "may substantiate more or less intensive sprawl".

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
- **What a road suburb looked like.** The closest dug parallel is outside Pompeii's Herculaneum gate:
  a row of shops of a regular two-room module under a portico, some with an upper floor, one a
  bronze caster's, with a villa behind and a tomb at the end (Zanella and others, _Chronique CEFR_ 2017,
  https://journals.openedition.org/cefr/1676). It is of the 1st century CE and gives no sizes for the
  shops. Nothing of the kind has been found for Rome in the window.
- **Appia: leave it.** The vicus Sulpicius and the shops flooded in 54 BCE (Cicero, QF 3.7.1) are in
  the texts, but SITAR has no dated dwelling or shop there before 14 CE and many tombs. Nothing
  supports more houses than the model has.
- **North and east: leave them green.** The city "had not expanded massively beyond the Servian Wall"
  there (Continentia). The praetor's stones of the early 1st century BCE kept the ground clear.
- **Southern Campus, Transtiberim: leave them.** The model already follows the evidence. The Pincian
  valley's few houses are of quality and stand apart (SITAR 2091, 2040, 1989): a loose suburb in gardens.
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
| 6   | Houses against the outer face, near gates on gentle ground; share of that length                  | 0     | 0     | 10%   | 25%     | 50%         | `AGAINST_WALL`          |
| 7   | Piazza Fanti: ditch filled and built on, Porta Esquilina to 280 m north                           | open  | open  | open  | filling | built       | `FANTI`                 |
| 8   | Wall by Maecenas's hall: 150 m gap, from 39                                                       | whole | whole | whole | gone    | gone        | `BREACHES`              |
| 9   | Merlons, parapet, top courses: whole to 82, then wearing stone by stone                           | whole | whole | worn  | broken  | mostly gone | `WALL_DECAY`            |
| 10  | South-east of the Porta Esquilina; roofed                                                         | 3%    | 4.5%  | 6%    | 11%     | 20%         | `QUARTERS`              |
| 10a | Caelian by the later Lateran; roofed                                                              | 0     | 0     | 0     | 0       | 13%         | `QUARTERS`              |
| 10b | Valley under the Pincian; roofed                                                                  | 5%    | 7%    | 7%    | 8%      | 12%         | `QUARTERS`              |
| 10c | Outside the Porta Raudusculana; roofed                                                            | 1%    | 2.5%  | 5%    | 8%      | 17%         | `QUARTERS`              |
| 10d | Outside the Porta Naevia; roofed                                                                  | 0     | 0     | 2.5%  | 6%      | 17%         | `QUARTERS`              |
| 10e | Outside the Porta Caelimontana; roofed                                                            | 0     | 0     | 0     | 0       | 18%         | `QUARTERS`              |
| 11  | Caelian, east of the Porta Caelimontana; roofed                                                   | 0     | 0     | 0     | 0       | 35%         | `LOOSE`                 |

Best supported: 1, 5, 7, 10 and 11. Most guessed: 3 and 9, whose dates no source gives, and 10c–10e,
where these notes have no house of these years.

- 6 and 10c–10e go together. The row against the wall is thickest by the gates and bare between; the
  suburbs carry on out from it, close-built at the gate and thinning to gardens. That there were
  suburbs is Dionysius's; that they stood at these gates, and their size, are guesses.

- Dense quarters stay full, so the contrast comes from loosening the hills.
- A house once built stays, but for one whose ground a later monument or garden takes.
- 1: two fifths of the Emporium's whole 69 ha cannot be roofed. The river, the roads, the Porticus
  Aemilia and the Horrea Galbana take too much of it, and a full grid comes to about a fifth.
- 2, 3, 4: no source says what the ground between the houses was used for. The model gives it the
  uses found in Roman towns, food before flowers: at Pompeii 9.7% of the town was productive garden
  and 5.4% ornamental (Jashemski's estimate, in Venner 2022, https://etheses.bham.ac.uk/id/eprint/13063/).
  The shares are guesses (`pipeline/src/rome/plots.ts`).
- 10: a share of plots says little, since one house on a field makes the plot built: half the plots came
  to some 3% of the ground under roofs. So these too are shares of the ground.
- 10, 10a, 10b and 11, the ground between the houses. Varro has it pay to grow gardens "on a large
  scale" near a city (_On Agriculture_ 1.16.3), and lists what bounds fields: a live hedge, posts and
  rails or wattle, a bank and ditch along public roads and streams, or masonry (1.14); or trees alone,
  pines, cypresses or elms (1.15). Cato has elms along roads and fences (6.3). Read in Harrison's
  translation (Project Gutenberg 12140). So the ground is worked edge to edge and bounded
  (`pipeline/src/rome/holdings.ts`); sizes, lines and shares are guesses.
- 11, before 27 BCE: vegetables, vines, fruit trees and grass are an inference from open ground inside
  a city. The Caelian's entry in Digital Augustan Rome names no use.
- 11: the shops and the house by them (Building 5) lie 78 m inside the wall as SITAR draws it, and
  "well outside" it by Digital Augustan Rome. The dates hold on either course, so the ground itself is
  kept open until 27 BCE.

## Still open

- G. Caruso and R. Volpe, "Mura serviane in piazza Manfredo Fanti", _Archeologia Laziale_ XII, pp.
  185–191: the excavation report for correction 7. Not read; no open copy found.
- Digital Augustan Rome's entries for the Quirinal, Oppian, Esquiliae and Agger are blank online.
- How the ground outside the gates was divided. No excavated garden plot there was found. R. Volpe,
  "Vino, vigneti ed anfore in Roma repubblicana", _Suburbium_ II (2009), pp. 369–381, and R. Witcher's
  chapter on agricultural production (2016) are the ones to read; neither was open. Vine trenches
  some 10 m apart are reported at Centocelle, further out, known here only from search summaries.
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
