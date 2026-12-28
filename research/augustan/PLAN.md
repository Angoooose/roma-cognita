# Rome to 14 CE: the plan

What to add to the model of Rome to carry it from 27 BCE to 14 CE, in what order, and what to
leave out. The evidence, with quotes, is in the five area files beside this one:
[north Campus](campus-north.md), [south Campus and river](campus-south.md),
[Forum and Capitol](forum-capitol.md), [Palatine to Emporium](palatine-south.md),
[hills and the whole city](hills-and-city.md).

Those files are leads, not records. Everything copied into `data/` follows
[the research method](../README.md) and passes `npm run data:validate`; most Platner & Ashby
quotes need trimming round scan errors.

Grades: **A** site and form known; **B** site known, form partly guessed; **C** too uncertain to draw.
A year marked *g* is a guess no source states, and its record must say so.

## What changes, year by year

| Year | Seen in the model |
|---|---|
| 27 BCE | Via Flaminia restored; flood |
| 27–23 *g* | Porticus Metelli pulled down, Porticus Octaviae built round its two temples |
| 26 | Saepta finished in marble |
| 25 | Pantheon; Stoa of Poseidon; first part of Agrippa's Baths |
| 25–20 *g* | Temple of Apollo Sosianus finished; marsh of the Campus dug into Agrippa's lake |
| 23 | Flood takes the Pons Sublicius; Marcellus buried in the unfinished Mausoleum |
| 22 | Jupiter Tonans on the Capitol |
| 21 | Pons Fabricius repaired |
| 20 | Golden Milestone |
| 19 | Aqua Virgo's arches; Baths complete, lake filled, Euripus and Pons Agrippae *g*; Parthian arch begun |
| 18–12 | Pyramid of Cestius |
| 17 | Secular Games: Theatre of Marcellus used unfinished; timber theatre by the Tiber |
| 16 | Temple of Quirinus, 76 columns; Iuventas burns |
| 15 | House of Vedius Pollio razed |
| 14 | Basilica Paulli and Vesta burn |
| 13 | Theatre of Balbus and its portico; Theatre of Marcellus (13 or 11) |
| 12 | Hut of Romulus burns |
| 12 or 9 | Basilica Julia burns; Forum repaved |
| 10 | Obelisks in the Circus Maximus and the Campus |
| 9 | Ara Pacis |
| 7 | Diribitorium, Campus Agrippae, Porticus Liviae; the fourteen regions; Concord begun |
| 5 | Arch of the aqueducts over the Via Tiburtina |
| 2 | Forum of Augustus and Mars Ultor; portico of Gaius and Lucius; Naumachia |
| 3 CE | Augustus' house and the Magna Mater burn |
| 6 | Temple of Castor |
| 10 | Temple of Concord; arch of Dolabella |
| 12 | Basilica Julia rededicated (the year rests on a disputed reading of Dio); flood |
| 14 | Augustus' funeral |

## Order of work

### 0. Groundwork

1. **The window.** Its last year is written in several places: `WINDOW` in
   `pipeline/src/rome/model.ts`, `LAST` in `packages/engine/src/rome/tiles.ts`, and `WINDOW` and
   `HOUSE_WINDOW` in `pipeline/src/rome/sitar.ts`. Give it one home. Check the model's size and
   frame time with 147 years in place of 107.
2. **Open ends.** 166 of 177 records in `rome.yaml` say `after 27 BCE`. The validator lists each
   one not yet reviewed; a review ends in `after 14 CE`, an end, or new phases. "Nothing
   found" in the area files is not proof of no change, and the record's note should not claim it is.
3. **Ground that changes.** The model has one ground for every year. Four things need more: Agrippa's
   lake in the old marsh, the square raised about 2.5 m by the Theatre of Marcellus, the
   Naumachia, and the site of the Forum of Augustus. Prove a method on the lake first. This is the main
   technical risk. The theatre's footings already draw a pit of their own, which may be the pattern.
4. **Growth curves** in `GROWN` run on to 14 CE, flat until step 6.

**The method, proved on the lake.** A design with a `pool` gets a dated patch over the one
baked ground (`dug.ts`, pipeline and engine); it costs nothing measurable when the year
crosses it. The other sites need their own shape of patch beside `digBasin`. A patch can
only go where nothing standing in its years was placed on the old ground, which holds for
the Naumachia and has to be worked round at Marcellus' square and the Forum of Augustus.

**Left for later steps.** The Petronia goes underground short of the lake's quay, its
channel not researched. The app's About text and AGENTS.md give the span as 133–27 BCE
until the world map goes on too.

### 1. The northern Campus: the biggest change to the view

| Build | Kind | Grade | Note |
|---|---|---|---|
| Agrippa's lake, Euripus, grove | new | B | ends `palus-caprae`; about 240 × 190 m |
| Aqua Virgo arches | new | A course, B form | the arch standing today is Claudius' |
| Pantheon | new | B porch, C behind | north-facing; a plain round court behind, marked guessed |
| Baths of Agrippa | new | B extent, C plan | the surviving rotunda is Severan or later |
| Saepta, with the Stoa of Poseidon as its west side | finish | B | |
| Diribitorium | new | B | widest roof in Rome, beams 100 feet long |
| Ara Pacis | new | A | wall 11.63 × 10.55 m, about 6 m high (P&A) |
| Obelisk and meridian | new | A, C | a strip of paving, not a whole plaza |
| Mausoleum | finish | A below, B above | standing from about 22 *g* |
| Campus Agrippae, Porticus Vipsania | new | B, C | park first; portico plain |
| Pons Agrippae | new | B line, C form | four piers; stone arches guessed |

### 2. The southern Campus and the river

Theatre of Marcellus finished (A); Porticus Octaviae (B); Theatre and Crypta of Balbus (B); the raised
square (B); Apollo Sosianus finished (A); Temple D refaced (B); Pompey's statue moved to an arch,
year *g*; Hecatostylum (B), which stood through the present window too and has no record;
Pons Fabricius and Pons Sublicius repairs; the Circus Flaminius paved, year *g*. The bank stones of
8 and 7 BCE are in the river's record, too small to draw. Left out: the round monument before
Apollo and the crossroads shrine of the vicus Aesculeti (both small, the first of doubtful date).

### 3. The Forum, the Forum of Augustus and the Capitol

Forum of Augustus with Mars Ultor (A plan, B elevation; four exedrae); Basilica Julia burnt and
rebuilt; Basilica Paulli rebuilt with the portico of Gaius and Lucius; Castor; Concord; Vesta;
Parthian arch south of Divus Julius; Jupiter Tonans (B site, C form); Golden Milestone;
the Forum's paving with its bronze inscription; Lacus Iuturnae. Left out: Ops and Jupiter
Feretrius on the Capitol, the Penates and the Janus Geminus (sites or forms not known).

### 4. Palatine, Circus and Aventine

Circus obelisk (A); Pyramid of Cestius (A); Horrea Agrippiana (B); Magna Mater burnt and rebuilt;
Augustus' house as a block, burnt in 3 CE; Diana as Cornificius' great temple (B, year *g*); Minerva (B);
Ceres kept a ruin, then a building site, to the end; a low first Monte Testaccio *g*.
Left out: the portico on the west of the Great Mother's precinct (its year is not known), Augustus'
own pulvinar in the Circus (year and form not known; the wooden box stays), and any fire at the
temple of Victory in 3 CE (disputed).

### 5. Hills, gates, tombs and the right bank

Porticus Liviae (A plan); Quirinus (B); Tiburtina arch (A); arch of Dolabella (A); Porta Esquilina as
an arch (B); Maecenas' "auditorium" (A plan); tombs of Eurysaces (A), the Casa Tonda (B) and Lucilius
Paetus (A/B); Farnesina villa (B); Naumachia (B size, C site).

Drawn, with these limits: the Casa Tonda's height and facing follow Paetus' tomb; the villa's lost north
half mirrors its south; the Naumachia lies where DAR maps it after Taylor, to within some 15 m; Quirinus stands on level ground near the find of the porticus, its place approximate.

### 6. The city between

- Suburbs grow where SITAR has houses or stores beginning by 14 CE: south-east of the Porta
  Esquilina, under the later Lateran, by the Pincian, and along the Campana. It has none on the
  Appia or by the Porta Collina, so nothing grows there. Building heights stay: no source dates a
  change.
- Shrines at the generated crossroads made anew in marble from 7 BCE *g*; with records, the Compitum
  Acilii (A), S. Martino ai Monti's Mercury (A) and the vicus Aescleti's altar (B), with its street and
  a small quarter *g*.
- The aqueducts' neighbouring trees rooted out in 11 BCE (A; which trees *g*).
- Urn-houses among the roadside tombs; with records, the tombs of the Arruntii (B), the Statilii (B, plan *g*)
  and the Vigna Codini (B).
- Marble on public buildings only. Ordinary houses stay plastered.

Left out: the Lacus Orphei (Augustan only by one scholar's link to the repair of the Anio Vetus, its form
three circles on the Marble Plan and a line of Martial) and the Aqua Alsietina, which has no known course
in the city. Still read only to 27 BCE: the Clivus Victoriae, Neptune by the Circus, the shrine of Victoria
Virgo, the arches of Scipio and Stertinius, and Pompey's gardens.

Each step ends with the area's open ends reviewed, `data:validate`, before and after shots,
and an independent check by [CHECKING.md](../CHECKING.md).

## Decisions, with what the plan assumes

| Question | Assumed |
|---|---|
| Actian arch: north, south or never built | Draw the Parthian arch only |
| Mausoleum obelisks: Augustan or later | Leave out: Ammianus gives them to later generations |
| Mausoleum's height: about 45 m or about 30 m, both from the Sovrintendenza | Von Hesberg's elevation: the statue's base ends at 45 m |
| Pons Aemilius: rebuilt by Augustus? | Leave the bridge as it is; its own supporters have dropped the claim |
| Augustus' house: the excavators or Wiseman | Keep the House of Livia as the block, and the temple of Apollo facing south-west |
| Pons Agrippae: the four piers or the Ponte Sisto | The piers, as Digital Augustan Rome, "with some reservations" |
| Porticus Vipsania: north or south of the Virgo | North, in the park, on Dio and Martial; the south site is in its record |
| Naumachia: Taylor's site or Coarelli's | Taylor's, as DAR maps it, marked uncertain |
| Basilica Julia fire: 12 or 9 BCE | 12 *g*, the range in the note |

## Left out

- **Site unknown:** amphitheatre of Statilius Taurus, Mars Ultor on the Capitol, Porticus ad Nationes,
  Augustus' ustrinum, Iuventas, Jupiter Libertas, Bona Dea, Vesta on the Palatine, Lupercal.
- **Bounds unknown:** Agrippa's gardens, south of the grove (Dio 54.29.4).
- **Form unknown:** arch of Drusus, Isis in the Campus. The arch at the Pons Aemilius and the arch of
  Lentulus and Crispinus are unknown in form too, but stood in place of two gates, so each is drawn as a guess.
- **Date not secure:** Macellum Liviae, tomb of Platorinus (perhaps 20 CE).
- **Later, though often shown as Augustan:** the standing Pantheon and basilica of Neptune, the Porticus
  Octaviae's surviving gateway, the vigiles' barracks.
- **Far out:** tomb of Caecilia Metella, 5.4 km from the Forum on the Appia. Well known, so worth adding last.

## Still to research

- Dimensions: the Tiburtina arch, the height of the Farnesina villa, Virgo arches, Diribitorium.
- The flanks and column height of Mars Ultor: the sources read disagree.
- Excavated houses in Digital Augustan Rome that no area file covers, chiefly on the
  Palatine, Velia, Caelian and Viminal, and the sanctuary of Isis on the Oppian. Many may
  belong to the present window as well.
