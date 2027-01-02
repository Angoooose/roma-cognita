# Roma Cognita — design

A GPU-rendered, game-quality interactive map of the Roman world with a timeline.
Imperator: Rome is the bar for how it should _feel_; the Barrington Atlas is the
bar for what it may _claim_.

---

## 1. Principles

1. **Accuracy first. Nothing is drawn that the data does not support.** Where
   the evidence is weak the drawing says so: a frontier the sources leave vague
   is drawn soft, and a kingdom whose extent nobody knows is drawn as a seat,
   not a guessed polygon. _The source's silence is not evidence._ One
   exception, kept apart and marked: the generated city of the model of Rome
   (§7.7).
2. **Everything is dated.** A record without a date range cannot take part in
   the timeline, so it does not ship. (A physical feature is dated too: "always"
   is a date range.)
3. **Every visual element encodes something.** Colour means politics, texture
   means physical ground, and a dashed line means uncertainty. There is no
   decoration for its own sake. This is what keeps the map from looking
   vibe-coded.
4. **Zooming in adds detail and never removes it.**
5. **Build small, structure for growth.** The map covers one period. Growing
   it means adding rows, never changing the schema or the renderer.
6. **Builds report their own doubt.** Every build prints what it could not
   confirm, what it moved and what it overrode.

---

## 2. Scope

| Decision    | Now                                                                                                                           | Grows to                              |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Time window | **133–27 BCE**, the Gracchi to Augustus's settlement; the city of Rome to 14 CE, his death                                    | any year; schema is open              |
| Frame       | **10°W–50°E, 22°N–58°N**: Ireland/Portugal to the Persian Gulf, Upper Egypt to Scotland; data carries a few degrees of margin | wider by config                       |
| Zoom        | continental → **regional** (towns, roads, villas, ~50 m/px)                                                                   | city-plan level is a separate product |
| Neighbours  | Parthia, Germania, Dacia, Britannia, Arabia: named, roughly bounded, not curated town by town                                 | curated as needed                     |
| Platform    | **desktop browsers only**, mouse and trackpad                                                                                 | —                                     |
| Licences    | code **MIT**; `data/` **CC BY-SA 4.0**, except `data/geometry/rome.geojson`, which is **ODbL** (drawn from OpenStreetMap)     | —                                     |

Every record carries its sources' licences, and the attribution is generated
from them. The one non-commercial source, the Digital Prosopography of the Roman
Republic (CC BY-NC 4.0), feeds only the people layer. It cannot be merged into
CC BY-SA data, so it is kept out of `data/`: it is fetched and built locally
(`pipeline/src/people/`), with its licence beside it (the "People" section of
[data/README.md](data/README.md)).

---

## 3. Architecture

```
roma-cognita/
  DESIGN.md
  data/                 hand-authored records (YAML) + geometry (GeoJSON) — the moat
  pipeline/             ingest, validate, bake — Node/TS
  packages/
    world/              projection, frame and tile addressing, shared by pipeline and engine
    schema/             zod schemas + TS types, shared by pipeline and engine
    engine/             the renderer and its public API (three.js)
  apps/
    explorer/           the map, a timeline, an inspector
```

npm workspaces, TypeScript, Vite. Anything else that wants the map imports
`packages/engine` and plugs in through the same API as the explorer (§9).

**Flow:** `data/` + external sources → `pipeline` (validate → join → bake) →
`build/` outputs (textures, tiles, JSON) → `engine` → apps.

**Stack:**

- **three.js WebGPURenderer.** It falls back to WebGL2 automatically, which
  matters because ~5% of desktop users, mostly on Linux Firefox, still lack
  WebGPU. Shaders are written once in **TSL** and compile to WGSL or GLSL.
  In Safari, whose WebGPU is about ten times slower into a multisampled target,
  edges are smoothed by adding up frames drawn a little off their place.
  Rejected: Cesium, MapLibre, Mapbox and deck.gl (too little control over the
  look, and built for a globe or Web Mercator); Bevy/wasm (too costly on the
  web); raw WebGPU (we would rebuild tiling and text for no gain).
- **Text:** msdf-bmfont-xml bakes MSDF atlases at build time, and the glyph
  layout is ours (§7.5).
- **Lines:** roads, rivers and borders are painted into the terrain in its own
  shader pass (§7.3, §7.4), so they sit on the relief at any tilt.

---

## 4. Projection and the world plane

**Albers equal-area conic, standard parallels 30°N and 50°N, central meridian
20°E, origin latitude 40°N.** Everything is pre-projected offline into a flat
world plane in metres, and the engine never sees lon/lat except at its API
boundary. The map is a plane, as in a game. There is no globe.

Scale error along parallels, computed for the candidates:

| parallels   | worst in frame   | worst in Mediterranean core (32–46°N) |
| ----------- | ---------------- | ------------------------------------- |
| 30 / 46     | 7.7% at 58°N     | 1.0%                                  |
| **30 / 50** | **5.0% at 58°N** | **1.5%**                              |
| 28 / 52     | 4.0% at 58°N     | 2.2%                                  |

30/50 is the compromise: Scotland pays a little so the core stays tight.
Because every output is pre-projected, **this decision is frozen.** Changing it
means rebuilding every file.

A known trap: d3-geo and polygon-clipping disagree on ring winding. The
pipeline normalises winding once, at ingest, and asserts it.

---

## 5. Data model

The core idea: **geometry once, time as a table.** Shapes are drawn once; everything that changes over time is a dated
row that refers to them.

### 5.1 Entities

| Entity             | What it is                                                                                                     | Key fields                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `source`           | A citable work or dataset                                                                                      | id, citation, url, licence                                                |
| `atom`             | Ground that is never subdivided at any date the data covers. It carries geometry and no politics.              | id, geometry, evidence (`surveyed` / `derived` / `schematic`), splitFrom? |
| `polity`           | A political unit, independent of ground: a province, a client kingdom, Parthia, a tribe                        | id, kind, dated names, parent relations                                   |
| `claim`            | **The time series.** Atom × polity × relation × interval                                                       | atom, polity, relation, interval, sources, confidence                     |
| `relation`         | A polity-to-polity link over time, e.g. a client kingdom is _client of_ Rome                                   | from, to, type, interval                                                  |
| `seat`             | A polity drawn as its capital because its extent is unknown                                                    | polity, place, interval                                                   |
| `place`            | A located thing: a settlement, fort, sanctuary or pass. Joined to Pleiades.                                    | id, pleiades, location, kind, interval, prominence over time              |
| `name`             | A dated, language-tagged name for a place, polity or feature                                                   | target, text, lang, interval, preferred?                                  |
| `route`            | A road segment, from Itiner-e                                                                                  | geometry, class, built interval, sources                                  |
| `landscape-change` | A dated correction to modern physical geography: add or remove water, marsh, reservoir removal, a river course | geometry, op, interval, sources                                           |
| `feature`          | Physical named features: rivers, mountains, capes, seas                                                        | geometry, names                                                           |
| `event`            | Something that happened: a battle, a law, a war the others are part of                                         | kind, interval, summary, partOf, after, where, parties                    |
| `person`           | Someone an event names, with their DPRR number if they have one                                                | id, names, dprr?                                                          |
| `faction`          | A side in Rome's own quarrels, where both sides are Rome                                                       | id, names, interval                                                       |

Claim `relation` values: `province`, `citizen-territory`, `client`, `allied`,
`independent`, `occupied` (e.g. the Parthian invasion of Syria in 40 BCE). Map
modes are just different joins over this table: owner, top-level power,
province status, and so on.

**Events link, each field to one kind of thing.** `partOf` and `after` name events,
`where` a place or feature, a party its people, faction and polity, and a claim's
`startedBy` and `endedBy` the events that moved the ground. One field that could name
anything would mean nothing, and nothing could check it. Each link is written once;
the loader flattens parties into `participation` rows, one a person, for reading it
the other way. That one event caused another is interpretation, and goes in `note`.

### 5.2 Time

- **Authoring format: explicit era strings.** `"63 BCE"`, `"14 CE"`, or a
  range `"c. 81 BCE"`. The build converts them to **astronomical integers**
  (1 BCE = 0, 43 BCE = −42), so arithmetic across the era boundary is correct.
  Nobody ever types a sign.
  - Writing −43 for 43 BCE and calling it "astronomical" is a real ambiguity.
    It is harmless while the window is entirely BCE, and stops being harmless
    the moment the window grows.
- **Fuzzy intervals.** Each endpoint is either a year or
  `{ earliest, latest }`. The renderer takes the midpoint by default, and the
  inspector shows the range.
- **Open ends.** `"before 133 BCE"` means the record starts before the window,
  and is distinct from an unknown start.
- **Precision:** the timeline works in whole years. An endpoint may carry a month
  and day with a `calendar` tag (`roman-republican` / `julian`), which order
  events within a year. The pre-45 BCE Roman calendar drifted months out of step
  with the seasons; a Roman date is kept and shown as it is, never converted, so
  events keep the consular year the sources and the claims use.

### 5.3 Uncertainty and review, as two separate fields

Confidence and review state are separate fields, never one scale:

- `confidence: certain | probable | uncertain`. How firmly the sources support
  the claim. **This is drawn.**
- `review: verified | draft | needs-check`. The state of our work on it.
  **This is reported by the build, never drawn.**

Every historical record needs at least one `sources` entry: a source id plus a
locator (page, map number, fragment). A `note` field holds reasoning that
should survive.

### 5.4 Identity

- **Pleiades IDs** wherever a record corresponds to a Pleiades place.
- Otherwise **our own stable slugs** (`hispania-citerior`). Never array
  positions, and never IDs from upstream files. AWMC OBJECTIDs are not stable
  across releases.
- Territory geometry is **authored, not ingested**: each atom
  is built by `npm run atoms -w pipeline` from the frontier its sources name —
  vertices at places (with Pleiades ids), legs along rivers (HydroRIVERS) or
  ranges (the DEM), clipped to land — so no upstream id is ever needed.

### 5.5 Atoms across a growing time span

Within one window an atom is "ground that never subdivides _during the
window_". A longer span will need atoms to split: a province divided, a
kingdom partitioned. The rule is **finest common subdivision**. When a new
boundary is needed, the atom is split into children with `splitFrom: parent`,
and claims on the parent are rewritten onto the children by a migration script
the build can verify. Atoms never overlap: the build cuts every earlier atom out
of each outline, and the validator asserts it.

### 5.6 Authoring format

- Records are **YAML**, one file per entity type, split further by region once
  a file grows large. YAML allows comments, multi-line notes, and reads well
  in diffs.
- Geometry is **GeoJSON** in lon/lat, keyed by the same ids.
- Everything is validated against `packages/schema`.
- **The build fails on any of these:**
  - a claim referencing a missing atom or polity;
  - overlapping claims on one atom with the same relation layer;
  - an interval with end before start;
  - a record with no source;
  - an atom set that does not cover the land it came from.
- It lives in git, edited by hand. An editing tool (a map-side inspector that
  writes YAML) waits until hand-editing hurts.

---

## 6. Sources

| Layer              | Source                                                                                                                                                                  | Licence                                                           | Notes                                                                                                                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Terrain            | **Mapterhorn** hosted tiles, Terrarium-encoded WebP to z12, mostly Copernicus GLO-30 in these regions                                                                   | various open; **terms of the hosted file unverified**             | 30 m global, finer in parts of Italy and Spain. Web Mercator, reprojected by the engine (§7.1). Also fetched and cached offline for the derivations (§6.1, §7.1). |
| Bathymetry         | **EMODnet DTM 2024** (~115 m) over the European seas, **GEBCO_2026** (15″, ~460 m) elsewhere, baked offline (§7.2)                                                      | CC BY 4.0; public domain with attribution                         | Drives the shallows                                                                                                                                               |
| Coastline, modern  | OSM land polygons, split edition (osmdata.openstreetmap.de)                                                                                                             | ODbL                                                              | Natural Earth 10m is too coarse at 50 m/px                                                                                                                        |
| Lakes              | **HydroLAKES v1.0** (≥ 0.05 km²)                                                                                                                                        | CC BY 4.0                                                         | Reservoirs (type 2) are dropped, which removes Nasser, Atatürk, Assad and similar automatically                                                                   |
| Coastline, ancient | Our `landscape-change` records: shores read off published reconstructions, filled over the Mapterhorn terrain (§6.1)                                                    | ours                                                              | AWMC's period layers were checked and not used: a handful of coarse, uncited polygons (`roman_open_water` is 2, Miletus and Ephesus)                              |
| Places             | **Pleiades**                                                                                                                                                            | CC BY 3.0                                                         | Importance is curated by us                                                                                                                                       |
| Territory geometry | **Our own outlines**, authored from the frontiers the cited scholarship names: rivers along HydroRIVERS, ranges along the Mapterhorn DEM, clipped to Natural Earth land | ours (CC BY-SA); public domain; HydroRIVERS **licence to verify** | `pipeline/src/atoms`. AWMC's `roman_empire_bce_60` was not used: one unnamed Roman extent, coarse, cut with straight lines, and ODbL                              |
| Rivers             | **HydroRIVERS v1.0**, sized by discharge; the Tiber's line from OpenStreetMap (§7.7)                                                                                    | **licence to verify**; ODbL                                       | Modern courses; where the Roman course differed, that is a `landscape-change` record                                                                              |
| Roads              | **Itiner-e**                                                                                                                                                            | CC BY 4.0                                                         | Only dated segments ship. Construction date kept per feature, so a road never draws before it was built.                                                          |
| Aridity / biome    | Köppen–Geiger 1991–2020, 1 km (Beck et al. 2023)                                                                                                                        | CC BY 4.0                                                         | Modern climate as a proxy for desert versus green; used coarsely                                                                                                  |
| People             | Digital Prosopography of the Roman Republic; Wikidata                                                                                                                   | CC BY-NC 4.0; CC0                                                 | Built locally, never written into `data/` (§2)                                                                                                                    |
| Reference only     | Barrington Atlas, Broughton MRR, Talbert                                                                                                                                | ©                                                                 | Cited, never copied                                                                                                                                               |

ODbL is share-alike but it is not CC BY-SA: a database derived from ODbL data
must itself be released under ODbL, so ODbL-derived layers (the OSM coast
mask, the OpenStreetMap outlines in `data/geometry/rome.geojson`) keep their
licence and are credited separately. The territory
outlines are clipped to public-domain Natural Earth land for that reason. The
attribution screen is generated from the `source` registry.

### 6.1 Landscape changes

These are changes visible at regional scale, each digitised from a published
reconstruction, and each reviewed like any record (`review`, §5.3).

**How a shore is made** (`npm run derive-coasts -w pipeline`,
`pipeline/src/landscape/`). Almost none of this exists as data, so each shore
is read off a dated figure in a published study, georeferenced against the
named sites on it, to the kilometre or so the figure supports. That line is
the landward side of an authored hull; the hull's other sides run out over the
sea or up hillsides. The derivation then floods today's terrain from the sea,
inside the hull, through ground no higher than a threshold: the figure says how
far the water reached, and the terrain gives its shape along the valley sides.
The same flood from a seed below a level draws a drained lake. Where the terrain
cannot help it gives way to the author: a lagoon whose basin the reclaimed
ground no longer shows is an outline (`polygon`); a town buried in the same silt
as its bay (Miletus) is kept dry by hand; land that has sunk since (Canopus,
the Saint-Ferréol lobe) is today's sea inside the hull. Every vertex says where
it comes from in `coasts.ts`, and every record in `landscape-changes.yaml`
cites its figures. Each run prints the areas and whether check sites (Ostia's
theatre, Priene, Lade, Utica…) fall on the water, the shore or the land where
the sources put them; its previews are the review surface.

**Drawn:** the Fucine Lake, Copais, Boibeis and the Fayum's Lake Moeris; the
Tiber mouth and its two lagoons, the Arno and Portus Pisanus, the Po delta and
the Ravenna lagoon; the Latmian Gulf, Ephesus, the Malian Gulf; the Gulf of
Utica, Lake Mareotis, the Canopic promontory and Alexandria's harbours; the
Rhône east of the Petit Rhône and the Saint-Ferréol lobe; the Ebro; the
Narbonne lagoon; the head of the Persian Gulf. Returned to land: the Valli di
Comacchio, the Grado lagoon and the Toshka lakes. Modern reservoirs (Nasser, Atatürk, Keban, Assad and the
like) go with HydroLAKES' reservoir type (§6).

- **Checked and not moved:** Aquileia's coast does not move at this scale. The
  Pontine Marshes are not drawn as water: drained enough by the Republic to be
  marsh and farmland.
- **Persian Gulf head:** the ancient shoreline is debated, so it is drawn with
  `confidence: uncertain`, at a middle line, with 20 km of shallows off it for
  the belt of flats the studies describe (`shelfKm`).

Sea level was about −1.35 m in the central Mediterranean (Lambeck 2004), which
is invisible at regional scale. It is not applied globally, because local
tectonics dominate.

---

## 7. Rendering

### 7.1 Terrain

- **A quadtree of heightmap tiles in the Albers plane.** A top-down strategy
  camera with limited tilt keeps this simple.
- **Reprojection:** a worker fetches the Mercator Terrarium tiles covering an
  Albers tile, resamples them into an Albers heightmap, and caches the result.
  The GPU only ever sees plane-space tiles.
- **Mesh:** a regular grid per tile, 64 segments a side, since lighting is per
  texel. Over the model of Rome deep tiles get a denser grid, up to 512 segments
  (about 5 m), so the ground follows its levelled sites (§7.7).
- **Lighting in the shader:** light from several directions, the north-west
  carrying it.
- **Ground colour** comes from data, not painting
  (`packages/engine/src/terrain/material.ts`):
  - **the colour family** (temperate, desert, steppe, dry summer, cold) from the
    climate texture (§6), baked by `npm run biome -w pipeline`;
  - **rock** from slope, and **snow** from height, lower where the climate is
    cold;
  - **deserts** paler on sand seas and darker and redder on rough ground, from
    the slope alone;
  - **wet sand** along low, flat shores;
  - noise at three scales (~60 km, ~6 km, ~600 m) so flat colour never reads as
    flat, moving only within the family the climate picked.

  The ground describes physical ground only. There are no invented fields or
  forests. Centuriation drawn from real survey data would be an evidenced
  exception. The one place farmland is drawn is round the model of Rome (§7.7),
  close in, keyed as generated like its houses.

- **Floodplains are records, not a runtime derivation.** Irrigated floodplain
  colour matters only where a great river crosses dry land: the Nile valley and
  delta, the Fayum, the Mesopotamian alluvium, Susiana. Each is a sourced
  `kind: floodplain` feature.
  - Its geometry is derived offline from terrain: height above authored
    channel lines (the seven ancient delta branches included), clipped to a
    loose authored outline.
  - It is baked into channel 1 of the coast mask.
  - Rejected: computing height above the nearest HydroRIVERS channel at
    runtime. The modern delta has one channel, so the delta came out lopsided;
    the reach cut-off drew straight edges; and every zoom level gave a
    slightly different answer, so the edges jumped as tiles swapped.
  - Rejected: modern land-cover data, which is anachronistic (20th-century
    irrigation schemes).

### 7.2 Water

- **The land/water mask is a signed distance field of the coast**, built by
  `npm run water -w pipeline` (`pipeline/src/water/`):
  - **Inputs:** OSM land polygons minus HydroLAKES (no reservoirs), then the
    `remove-water` and `add-water` records (§6.1), which win over both. One
    landscape for the whole window: each shore is drawn as it stood about 50 BCE.
  - **Channel 2 is ancient sea:** inside an `add-water` shape whose surface was
    the sea, how far each texel lies from its edge, to 4 km (further where a
    shape shelves more gently). The modern plain under an old bay stands a few
    metres up, and everything that reads height would have drawn it as a lake on
    today's relief — flat lake colour, no surf, the furrows in the water. So the
    terrain worker lays that ground at sea level wherever channel 0 says water
    (an island keeps its hill), and gives it a depth from the distance: a gentle
    ramp to 12 m, not a reconstruction, with the baked bathymetry winning where
    it is deeper so the old bay's mouth has no seam. The distance is in metres,
    not texels, so every level encodes the same ramp.
  - **Layout:** tiles use the terrain quadtree's own addresses and texel grid,
    for levels 0–10. Texels are 27 m at level 10; the deepest terrain (level 11,
    13.5 m) reads a window of its level-10 ancestor. Anything coarser (108 m at
    level 8) rounds every harbour mole, spit and islet into a blob next to 15 m
    relief.
  - **Encoding:** distance is clamped to ±16 texels, quantised to 8 bits, and
    stored as lossless WebP (~5 KB per tile).
  - **Skipped tiles:** tiles with no shore are not written. `index.json`
    records, for levels 0–8, whether each is all land or all water. Below that
    a tile is simply written or not: an unwritten one has no shore within
    reach, so its ancestor's field already describes it.
  - **Packs:** levels 0–5 are loose files. Every tile from level 6 down lives
    in the pack of its level-6 ancestor (`packages/world/src/pack.ts`), read
    with HTTP range requests. A static host counts files (Cloudflare Pages
    allows 20k), and levels 9–10 alone are hundreds of thousands of tiles.
  - **What it gives the shader:** from one field, a crisp antialiased coast at
    any zoom (the edge is where the field crosses zero, found to sub-texel
    precision), a screen-space shore rim, and a hairline of ink. Land below sea
    level (Qattara, the Jordan valley) is land, because the mask, not the
    height, says what is water.
- **Depth is baked too** (`npm run depth -w pipeline`, `pipeline/src/depth/`),
  after the coast mask, whose tile codes say which tiles are dry:
  - **Sources:** EMODnet DTM 2024 (~115 m) wherever it reaches, which is every
    European sea; GEBCO_2026 elsewhere (the Red Sea's east, the Gulf, the
    Caspian). EMODnet is fetched in 2° chunks from its WCS into `.cache`.
  - **Sea under the source's land.** Neither source's shore agrees with OSM's;
    GEBCO's can sit half a kilometre off. Where the mask says sea but a source
    says land, depth would read 0 and draw a turquoise fringe unrelated to the
    sea floor. So each source's sea is carried a short way under its land (1.8 km
    EMODnet, 3.7 km GEBCO) before sampling.
  - **Smoothed by depth.** EMODnet is a patchwork of surveys, and each
    footprint and track line leaves a straight-edged step: coloured by depth,
    the open sea would read as a grid of boxes appearing tile by tile on zooming
    in. The bake blurs the depth with a radius that grows with it — 100 m in
    the shallows, 1 km from 400 m down — so shelves, banks and channels keep
    their shape and the survey seams offshore go. Land does not drag the blur
    shallower (normalised convolution), tiles are sampled with an apron so
    neighbours agree, and every level blurs by the same metres, so a coarse
    tile standing in for finer ones shows the same sea.
  - **Surfaces:** depth is measured from the local water surface. The Caspian
    (−28 m) and the Dead Sea (−430 m) are listed with their modern levels.
  - **Layout:** levels 0–5 sample the GEBCO halving that matches their texel.
    Level 6 (431 m) and below average the fine source over each texel. Levels
    7 and 8 are written only where they differ from the tile above by more than
    1 m + 3%, in water shallower than 600 m; the open sea reads a window of
    level 6.
  - **Encoding:** √depth in 1/32 steps (0.15 m at 6 m, 4 m at 5,000 m), gradient
    predictor, deflate (`packages/world/src/depth.ts`). A byte per texel bands
    the shallows ramp; this is ~30 KB for a level-8 tile full of shelf.
  - **Not tied to the shore distance.** A runtime limit on the floor (falling
    no faster than 1:2 from the drawn coast) does not work: the shore distance is
    clamped at 16 mask texels, a reach that differs between tiles with coast and
    without, so it caps whole coastal tiles at ~215 m and draws a lighter
    rectangle round every island.
- **Shading** (`packages/engine/src/terrain/water.ts`) keeps the paper tier's
  contrast far out and adds detail only as it becomes resolvable:
  - **Colour from depth** in exponential steps, as light falls off in water:
    sand showing through the first few metres, turquoise over the shelf, a mid
    blue on the slope, navy in the basins. Lakes are told apart from sea by
    their surface height and take a flat colour.
  - **Surface:** four octaves of noise (1.6 km, 250 m, 60 m, 15 m)
    perturb a normal lit by the map's north-west light, with a warm glint and a
    sky sheen that grow as the camera tilts. The noise repeats every 256 cells
    and each tile gets its offset into that period in double precision: world
    kilometres over a 15 m wavelength overflow float32 and drew the ripples on
    a grid. Value noise, warped octave by octave, with a sine-free hash, since
    both plain value noise and a sin hash show straight lines close in. The
    noise is baked once into a tileable texture (value and gradient, four
    texels a cell), so an octave is one read rather than eight hashes.
  - **Cost:** the surface and surf sit behind branches that only water pixels,
    close enough in to show them, take; an octave finer than a pixel is
    skipped. Measured against the same terrain without them (paired, Retina,
    M-series): +0.1 ms a frame inland, +0.3–1 ms over water (4–13%), where the
    same noise computed unbranched cost up to 25%.
  - **Surf in metres:** lines 28 m apart over the last ~120 m of gently
    shelving shores (not cliffs), broken by noise, with foam at the water's
    edge: the engraver's waterlining, read as surf. A darker band of wet sand
    runs along low, flat shores.
  - **Nothing moves.** No drifting swell or rolling surf: motion is a game's
    idiom, it pulls the eye from what the map is about, and a still map only
    needs drawing when something changes.
  - **The overview rim** (a few pixels of shallows along every coast) is kept
    only far out. It is measured in the camera's metres per pixel: measured in
    the field's own derivative, it would draw a square around every islet
    smaller than a mask texel.

### 7.3 Politics: the atom field

`npm run politics -w pipeline`, `packages/engine/src/politics/`. It follows the Imperator technique, splitting
_where_ from _who_, with one change: borders come from a distance field, not
from vector lines.

- **Offline, the atom field.** Tiles on the terrain quadtree, levels 0–6, with
  431 m texels at level 6. The atom outlines are ~1 km, so level 6 already holds
  everything they know. Each texel stores:
  - the pair of atoms either side of the nearest boundary;
  - the signed distance to that boundary, reaching 48 texels, on a square-root
    scale: fine near the line, coarse where only the glow reads it.

  Land and sea come from the coast mask, so a fill stops exactly where the drawn
  coast does. The sea takes its nearest land's label, so a fill reaches the
  coast at any texel size. Also handled:
  - slivers between the atom outlines' Natural Earth coast and OSM's;
  - small islands no outline covers;
  - gaps left between neighbouring outlines.

  Each of these goes to the nearest atom. Any other land is unclaimed, label 0.
  The result is about 1,000 tiles, 3.4 MB, baked in about 20 s.

- **Runtime, who held it.** Two 2048×3 tables, `from` and `to`, one column per
  atom:
  - row 0: fill colour and coverage;
  - row 1: polity, power, evidence, and a sea flag;
  - row 2: border ink, and a client flag.

  A third table holds, per atom, how far it has faded from `from` to `to`, and how
  far its claim has thinned for the legend (§8.3).
  `setYear` rewrites only the atoms whose holder changes, and each fades on its
  own clock, so dragging the timeline never restarts a fade already under way.
  A land name that comes or goes fades with it. It never rebuilds a tile.

- **Colour by power.** A polity takes the colour of the
  power it answers to, found by following `province-of`, `client-of` and
  similar links up to the top. A power's own ground and its provinces are one
  colour, told apart by borders and names: a shade between them would mean
  nothing. Client kingdoms are the colour washed towards parchment, each with a
  small, stable shift. Other powers are muted blues and sea-greens: never a
  colour the ground has, nor a violet, which nothing else on the map does. Colours
  are style, in `politics/palette.ts`, not data.
- **One sign for each thing.** Hue says who holds the ground, paleness that a
  client does, and a soft edge that the frontier is rough.
- **Doubt is asked for, not drawn.** An uncertain claim is as solid as any other.
  Every sign for it on the map itself fails: stripes read as occupied or disputed
  land, dots and question marks are the first thing seen, a texture fine enough to
  sit quietly is not noticed, and a fainter colour is only a browner one, because
  the ground shows through every fill. So the legend shows the uncertain claims
  alone, at any zoom (§8.3), and a click on a place says how sure its record is.
  In the panels, on paper, uncertain is fainter.
- **Borders are drawn in the terrain shader from the field**, not as vector
  segments. The shader:
  - takes labels from the nearest texel, never interpolated;
  - interpolates distance from the four texels around, each re-expressed
    against the nearest texel's pair so no phantom line appears midway between
    two boundaries.

  Drawing in the terrain pass means borders sit on the relief at any tilt with
  nothing to z-fight, and one field gives the line, its antialiasing and the
  glow. What shows is decided per pixel, per year:
  - nothing between two atoms of one polity;
  - a light line between provinces of one power;
  - a full border plus glow between powers, around a client kingdom, or where
    claimed land meets unclaimed;
  - nothing on water.

- **Evidence styling.**
  - A schematic boundary has no hard line and no glow: a faint, wide soft band,
    with the fill fading in across the zone. It reads as a region's margin, not
    a frontier.
  - There is no dashed line: a dash needs an along-line coordinate the field
    does not have.
- **Zoom tiers (§7.6).**
  - The fill runs from 82% at the overview to 10% close in. It holds through the
    regional scale, where a fill half gone could not be told from its neighbours.
  - The glow stays at 70%, sized in pixels and capped at 15 km. The contrast
    between a strong edge band and a lighter interior is what makes a border
    read.
- **Picking** reads the level-6 tile on the CPU: plane position → atom →
  claim(year). There is no GPU readback. It ignores relief, so a steep tilt can
  mis-pick near a border.

### 7.4 Lines and points

Roads, rivers and borders are all painted into the terrain in its own shader
pass (§7.1, §7.3), so they sit on the relief at any tilt.

**Roads** (`npm run roads -w pipeline`, `packages/engine/src/roads`). The source
is Itiner-e, static version 2024, CC BY 4.0. What matters about it:

- **The coordinates are EPSG:3395.** The source's GeoJSON is ellipsoidal World
  Mercator, not EPSG:4326, and is unprojected with an iterated latitude.
- **Only dated roads are drawn.** A segment is kept only when the source dates
  its construction to 27 BCE or earlier (`pipeline/src/roads/dating.ts`, in
  astronomical years):
  - `Cons_per_e`, the Roman builder, outranks `Lower_Date`, the older route;
  - the latest bound of a range decides.

  That leaves the Republican trunk network as historians name it. An undated road
  cannot take part in a time series, so it is dropped, not drawn faintly.

- **Corrections to its dating** (`data/road-corrections.yaml`).
  Itiner-e leaves some of the oldest roads out of Rome undated, and dates the
  Salaria by a later paving ("Late Republic (72–30 BCE)"), which would leave them
  missing round the city. Where the sources show a road in use in the window, a
  record dates every segment of that Itiner-e line from then, with its sources, and
  the build prints each line it corrected: the Salaria (Livy 7.9.6), the Nomentana
  (3.52.3), the Labicana (4.41.8), the Latina (Platner & Ashby, pp. 564–565), the
  Ostiensis (its paving of 260–240 BCE, SITAR 4707) and the Praenestina (a milestone
  of the 2nd century BCE). That makes 419 lines. The Portuensis (Claudian), the
  Ardeatina (unattested in the window) and the road to Veii (no bridge to it) stay
  undated.

- **Each segment keeps its first year**, and the shader shows it only from then,
  so a road built in 46 does not draw at 68 BCE.
- **The tile field** holds, per texel, the distance to the nearest road, plus
  one exact integer packing its year, class and certainty. At a tie between two
  roads, the older one wins, so a junction never waits on the newer road.
- **Style:** a cased road, the atlas symbol; a bare hairline reads as
  unfinished.
  - A cream core between fine dark edges, 3.2 CSS px wide for main roads and
    2.4 for secondary. It is the same language as the settlement names: light
    type with a dark halo.
  - Main roads appear from 900 m/px and secondary from 400, never at the
    overview.
  - Certainty sets the strength: surveyed 100%, conjectured 80%, hypothetical
    55%.
  - No dashes: they need an along-road coordinate per texel, which half floats
    cannot hold at close zoom.

**Points** (`packages/engine/src/labels/PlaceLayer.ts`).
Settlements and seats are screen-sized: each is anchored to its place and offset in
pixels by the vertex shader. The anchor stands on the ground — its height from
Mapterhorn at z10, baked into places.json, times the terrain's vertical
exaggeration — so a tilted view does not slide a hill town's marker off its hill.
Rome's monuments stand on the model's ground and, while the model stands, rise with
it to the top of their building (or, where it is not drawn, of the roofs round it),
so each dot, and the foot of each tag's leader, sits on its temple's roof.

- **Markers** are drawn in pixels, like engraved symbols: fixed stroke widths, one
  pixel of antialiasing, no halo discs, which read as a generic web map.
  - A town is a small ink dot with a paper hairline.
  - A capital (provincial or royal seat) is a fine ring round a dot, with paper
    between them.
  - Rome has a second, finer ring.
  - A kingdom drawn as its capital (`seats.yaml`) is a diamond in its power's
    colour, outlined in ink.
- **What shows**, kept sparse so the overview is not crowded:
  - Rome shows at every scale. Tier 1 appears from 3,000 m/px, then 1,500, 800
    and 400 for tiers 2–4.
  - Seats name their kingdom from 1,700 m/px in. Further out, the territory
    colours carry it.
- **Faces:**
  - Capitals are set in Cinzel in mixed case, whose lowercase are small
    capitals, tracked +6%.
  - Towns are set in EB Garamond Medium; Regular breaks up at 15 px.
  - A seat is lettered first with its kingdom's name in Cinzel capitals. Its
    city follows in Garamond once the zoom would show that city anyway.
  - Sizes are 18–15 px, Rome 19.
- **Names keep to the land.** The pipeline measures, on the coast mask, how much
  land lies under a name on each side of its place, at five scales, and
  placement tries land sides first.
- **One style everywhere:** settlement names are light
  type (`#F3EBDA`) with a soft dark halo, 2.4 px wide, over land or sea. The
  hierarchy it gives: territories are dark capitals printed on the land,
  settlements are light type above it, seas are gold italic.
  - Light reads over busy relief, where dark ink sinks into it.
  - Dark everywhere reads worse.
  - Choosing light or dark per name, by the ground under it, reads as random:
    neighbours differ, and names flip as the zoom crosses a threshold.
- **Rome** is set at 19 px against 18 for the other great cities. Its double
  ring and Cinzel capitals carry its weight, not size (22 px looks
  oversized).
- **Knockout.** Where Rome's name is set over territory lettering, that
  lettering fades to a ghost inside a box around the name, as a printer cuts a
  territory name back around a city. The box is a screen rectangle, updated
  every frame, and applies to land lettering only.
- **Collision** is greedy by rank (tier, then status). Each name tries its
  record's `labelSide` and the land-first order. Territory and sea lettering
  are obstacles. Only Rome may be set over them: a map without Rome is wrong,
  a crowded one only crowded.
  - It re-runs when the scale changes by more than 4%, or the tilt, the size or
    the year changes. A pan never triggers it.
  - Names fade in and out over 220 ms.
- **Rome's monuments** are mostly left to be asked about, so the reader sees the city and
  not its labels.
  - **Names:** a view names up to five landmarks (`LANDMARKS`, the best known first), from
    1.5 m/px, in light type with a close dark edge. Where it has fewer than three, other
    monuments make up three from 0.9 m/px. Names keep 130 px apart, and one already shown
    gives way only to a much better known one, so they hold still as the view moves. They
    are chosen again when a pan has gone an eighth of the view.
    A name hangs on its own building's roof: where another stands within 8 m of its
    recorded point, as Juno's temple does inside the Porticus Metelli, it moves to the
    nearest broad part of its own.
  - **Dots:** from 0.9 m/px every other monument less than 90 px across has a faint dot
    on its roof, which tells a building on record from a generated one. A larger one is
    its own mark: dots on every roof of a precinct say nothing of which is whose.
  - **Pointing:** the monument under the cursor is outlined whole in gold, with the
    faintest glow inside, so that where temples stand close in a court it is plain which
    is meant and where it ends. A dark hairline round the gold keeps it from being lost
    on pale stone. The building keeps its own colours: a wash strong enough to be seen
    hides its stone and tiles, and is heavy on anything as large as a colonnade. The
    line follows what is seen of the building, stops at names and tags, and is not drawn
    round its gaps. The one open in the inspector has a fainter line and no glow.
    A monument is found by its own triangles (`rome/shapes.ts`), or within 6 px beside
    them, and never through a generated building in front.
  - **Tags:** the monument under the cursor, and the one open in the inspector, has its
    name on a paper tag: ink on the event plates' paper, held over the building by a
    leader whose foot marks the roof, or the spot where the cursor came onto it if the
    roof's middle is over 160 px off. Where the name is already shown, the paper comes in
    behind it and its letters turn to ink without moving; a tag that is up keeps its
    place when its building is clicked. The tag of what is only pointed at lets the cursor
    through to what it covers. On a touch screen a tap opens the building and so tags it.
  - A tag on every building is legible but covers the city, and a shade behind bare type
    reads as a smudge.
- **Picking:** a click within 10 px of a visible marker, or on its name, opens
  the place, ahead of the territory under it.
- **Events** are marked only while the reader has them open; otherwise the map carries
  none. A mark is a point and a plate: the event's name and day on a small sheet, tied
  to its spot by a leader, as a map annotates a site.
  - The point says how surely it is placed: a dot at the spot, a ring for somewhere
    near a named place, a broken ring, with a "?" after the name, where the place
    itself is in doubt. The size of a ring is fixed and claims no distance.
  - An event with no place has no mark and is told in the list alone.
  - Plates are HTML over the canvas (`EventMarks.tsx`), set greedily: the open event,
    then the others. A plate keeps clear of the panels, other plates and other points,
    prefers not to cover a town's name, and its leader crosses no other. One that
    finds no room leaves its point, which names it on hover (`lib/plates.ts`).
  - Events at one spot share a plate: the first, and "+n" that opens to the rest.

### 7.5 Labels

Territory and water names: `pipeline/src/labels`, `packages/engine/src/labels`.
Settlement names are in §7.4.

- **Fonts** are baked to MSDF atlases by `npm run fonts -w pipeline`
  (msdf-bmfont-xml): Cinzel for land and EB Garamond italic for water, both
  OFL. The licence texts ship beside the atlases.
  - The atlases are Latin, with the diacritics transliterated forms use.
    Kerning comes from the atlas's own pair table; polytonic Greek would need
    OpenType shaping (harfbuzz).
- **Glyph layout is ours.** Each glyph is centred on the path at its own arc
  length and turned to the path's tangent there.
  - There is one mesh per typeface, rebuilt only when the year changes.
  - Names are sized in metres, so they grow with the land they name, and each
    fades in and out by its cap height in pixels.
  - Land names are dark ink with a faint paper halo; water names are gold on
    the sea (§8.1).
- **Territory names are placed offline, per distinct territory** (a polity plus
  the set of atoms it holds, so once per claim change, not per year):
  - rasterise the union and keep its largest piece;
  - distance-transform it;
  - take the principal axis weighted by depth²;
  - walk the ridge, the deepest cell in each slice across the axis (after
    Barrault; Krumpe & Mendel 2020);
  - fit a depth-weighted parabola and flatten it until it stays inside;
  - take the largest capitals whose centred text fits the curve and never sits
    on ground thinner than the letters need, then open the tracking to fill
    about 72% of the curve.
- **No name tilts more than 35° from horizontal, plus 10° of bend at its ends**,
  or a tall land such as Aegyptus would be lettered almost vertically. The axis is
  clamped, every angle in range is tried, and the one giving the largest letters
  wins. Tall, narrow lands get a name across them, not one the reader has to
  turn their head for. Everything reads left to right.
- **Water names** follow courses placed by hand (`pipeline/src/labels/seas.ts`),
  stored as the sea records' line geometry, and are sized to fill 90% of the
  course.
- **Not built:**
  - collision among territory names themselves (they sit inside their
    territories and have not needed it; settlements avoid them, §7.4);
  - two-line names;
  - thinning labels by the ink on the plate.

### 7.6 Zoom tiers

| Tier          | Scale                         | What it looks like                                                                                                            |
| ------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Paper**     | whole frame                   | Flat political colour, the unfinished sketch beyond the known world, a dark sea with gold italic sea names, almost no terrain |
| **Political** | a region of the Mediterranean | Political colour over lit relief (terrain shows through as light and shade), large curved names, borders, main roads          |
| **Terrain**   | a province or smaller         | Ground colour, glowing borders instead of full fills, roads, settlements, physical names, the shore band and foam             |

The tiers crossfade continuously with camera distance. They are never hard
switches.

**Beyond the known world** (`data/known-world.yaml`, c. 63 BCE) the map stops
claiming anything at every tier. The colour ends at a ragged wash edge and what
is left is an unfinished sketch in ink on paper: the coast with a few offshore
lines, rivers, contours on the high ground, and the 5° graticule. The lines give
out one kind at a time, like a pen running dry, until only paper and graticule
remain; the paper runs on past the terrain data, so the data's edge never shows.
Every line is drawn from the same physical data as the coloured map. The known
world is the union of the ring, every atom and a 150 km reach round every place,
so it never leaves out something the rest of the data draws.

### 7.7 The model of Rome

`data/places/rome.yaml`, `pipeline/src/rome`, `packages/engine/src/rome`. Zoomed
right into Rome, a model of the city rises out of the map's own terrain: below
~14 m/px it starts to rise, and it stands by 8. It is the one exception to §2's
"city-plan level is a separate product": a capital drawn in detail is normal in an
atlas, and nobody expects every town to get the same.

**It is also the one exception to §1.** A plan drawn only from what is sourced is
sparse and reads as a data overlay. So the model shows what nobody can map
building by building — the houses and blocks of flats between the monuments — as a
generic, generated fabric, drawn as realistically as what is known of the city in
general allows. That realism must not pass for knowledge of any one house, so
everything in the model carries how it is known (`evidence.ts`), and the legend and
the inspector say it:

- **Known form.** It stood, and remains, texts, coins or the Marble Plan show its plan and
  something of what rose on it. Its size or its height may still be inferred, as its
  design's note says. The city wall, the aqueducts, the Forum's square and the streets of
  sure line are with these.
- **Form guessed.** It stood, but no source gives its form, or no more than its
  foundations are known; it is drawn as a likely one of its
  kind, or a temple as a plain shape (`guessed` in `designs.ts`). This follows the year: the Temple of Portunus is a
  guess until its rebuilding. The streets of less certain line are with these, and the
  recorded gardens and groves, whose planting is inferred.
- **Generated.** On no record: the houses, the main streets and lanes between the known
  ones, the tombs along the roads, the fields.

Those are for a whole building, which is what the legend asks of a whole city. **How each
part of one building is known** is asked of one building at a time, so the inspector
answers it: the record's `form` (data/README.md) lists what sources say of its base,
columns, capitals, walls, roof, decoration and court, each line opening the words it rests
on, and then what is guessed or disputed. It takes the place of the one line for the
building where the record has it.

The panel opens with the record's `note`: the building's story, and any doubt a reader
should know, in a few plain sentences. Why a year or a line was chosen, and which scholars
hold what, is its `reasoning`, folded at the foot.

What is known and what is generated are kept apart in the data too:

- **Known**, from the records (every one dated and sourced, like any place):
  - **Each built as itself.** Every known building has a design
    (`pipeline/src/rome/designs.ts` and `designs/`): its type, its size, its
    columns, its stairs and the way it faced, as its sources give them for 133–27
    BCE, with those sources in the design's note. The engine knows how each type
    is put together (`architecture.ts`, `monuments.ts`); the design says which
    building it is. So the Capitol's temple is a Tuscan temple with three rows of
    six columns, three cellae and a gilded roof; Castor's the Metellan octastyle
    with its speakers' tribunal and side stairs; Vesta's a ring of twenty Ionic
    columns on three steps; Pompey's theatre a cavea of three arcaded storeys
    with Venus Victrix's temple at its top, on a block of its own behind the
    seats, and a planted portico behind its stage.
    - **Placing.** A design stands on its record's surveyed outline (its box and
      axis) unless it gives a centre, a size and a bearing of its own: where the
      outline is of a later rebuilding (Castor's Augustan podium, Concord's
      Tiberian one) or there is none. Where it gives none of them, the monument is
      placed as its point says, facing downhill.
    - **Where Platner & Ashby are superseded** (the Largo Argentina, the Forum
      Boarium, the Circus Flaminius, the Palatine's temples, the Late Republican
      phases of the Forum) the designs follow Digital Augustan Rome and the
      Digitales Forum Romanum for the modern literature, and the Sovrintendenza
      and Musei Capitolini for what the excavations found.
    - **Where only a temple's name, date and rough place are known** — Mercury, Juno
      Regina, Luna, Diana and Minerva on the Aventine, Salus and Quirinus on the
      Quirinal, Tellus, Juno Moneta, Aesculapius, Faunus and Jupiter on the island — it
      is a plain shape (`DEFAULT_TEMPLE`, unknownTemple.ts): a platform, a closed room,
      a porch and a gabled roof, in the houses' own plaster and tiles and no more
      closely drawn than they are, the same size and shape for each. A little ground
      before the steps, by guess, is kept clear of houses. A seat stands for a kingdom
      of unknown extent (§1); this stands for a temple. What is told of it is in its
      note. What is recorded round it is drawn with it: Juno Lucina's grove and wall,
      the two doors of Honos and Virtus, the width of Pietas from the corner of its
      podium, the column before Bellona, the opening in Semo Sancus' roof. Fides, Concord, Portunus and Bellona are plain
      until the rebuildings of which something is known. A temple gets a model of its
      own once a source says something of the building itself: the plan of its
      foundations, its picture on a coin, a description. Buildings with no remains whose
      form is a published hypothesis (the Curia Hostilia, the Basilica Porcia) are drawn
      to it, and their records say so.
    - Proportions a source does not give are Vitruvius' rules of thumb: a column
      seven diameters high for the Tuscan, nine for the Ionic, ten for the
      Corinthian; an entablature about a quarter of the column; a pediment a
      ninth of its width high.
    - **Capitals** (`packages/engine/src/rome/capitals.ts`) follow Vitruvius' rules for
      each order too, all of one order alike, since few temples' own are known. A
      column always has its capital's plain form; its carving (leaves, scrolls,
      mouldings) is laid over that close in, as copies of one shape, under
      0.12 m per CSS px, and in full under 0.035. The Corinthian's leaves, stalks
      and scrolls are set as Morgan's plate of Vitruvius' capital draws them. Shafts are plain, though many were fluted.
    - **On a slope** a design may stand as a terrace on its highest or middle
      ground, its foundations running down to the lowest (`level`): the Area
      Capitolina and its temples, and the Tabularium.
    - **Statues in an open court** are drawn where a source names them, in the years
      it gives for them, though where each stood is seldom recorded: the Area
      Capitolina's are placed by guess, and its note says so and which heights are
      known. Temples and shrines named there whose place is not known are left out,
      since a building would claim more than a statue does.
    - **A road with no trace left** is drawn only where its two ends are known and a
      source argues for the way between: the last climb of the Clivus Capitolinus to
      the precinct's gate, through Scipio's arch.
    - **Its site levelled.** Each designed building's site is cut and filled level
      in the ground everything stands on (`ground.png`, model.ts), the larger
      first, so a temple in a forum stands on the forum: at the mean of the ground
      under it, or its lowest where it was cut into a slope (Caesar's forum, cut
      into the Arx behind a peperino wall "12 m high", Platner & Ashby, p. 227), or
      its highest where it was built out as a terrace. A building with a high front
      over lower ground may keep its own level and leave the ground below as it is
      (`ledge`), as Metellus' portico stands 1.7 m over the Circus Flaminius. A walk 3 m wide runs round
      it at its level; beyond, the ground eases back over 10 m (over 70 round the
      Saepta, since the ground is the same in every year and its outline would show
      in the Campus' grass before it was built), and where the site
      is cut deep into rising ground a retaining wall of squared tufa
      holds it back (`chain`, relief.ts): one line round the corners under an even
      coping, no higher than the ground behind needs, and none for a short stretch or a
      low bank. On its sides and back a building's own foundations go down to lower
      ground; before its front earth is banked up to its steps. The terrain over the model's board is drawn on a grid of
      about 5 m (§7.1) so it follows the levelled ground.
    - **The ground between the buildings** is worked as earth is (relief.ts), over the
      whole city. A bank lies no steeper than about 27° (37° as drawn), so what
      levelling left steeper slides, but not through a wall, from under a building or
      into the river (`slide`). A street is cut level across the slope it climbs, on a
      shelf that eases into the hill either side, and its rise is evened along it
      (`bench`). A lane ends at the last house it serves (`trim`). Where these rules
      give something no builder would have made, the place is set by hand, with its
      reason, in one table (`MENDS`, mends.ts); a level a source gives goes in
      ground.ts instead. All of it is generated ground, and claims nothing.
    - **A hill the terrain has lost.** Where a front was cut into a hill that the
      smoothed terrain shows nearly level, the hill is raised behind it in the same
      ground (`bank`, model.ts), to the height a source gives and clear of the streets
      at its foot: the Monte d'Oro over the tomb of the Scipios, 12 m above its floor
      (D'Andrea 2023, p. 35). The hill's outline is a guess, and the note says so. Away from the front its
      top is uneven and its slopes worn round, and it runs out before a street. The plots
      rock breaks into are left to grass whole (`rock`, fields.ts), so the turf ends at
      the hedges.
    - **Rock faces are sculpted.** The terrain's mesh turns no quicker than every 5 m,
      so a cliff on it is a smooth ramp. A design that stands against rock, or is cut
      into it, gives the line of the rock's foot and its height along it (`crag`), and
      the pipeline (crag.ts) shapes a patch of ground there at 0.7 m: a broken face in
      ledges, turf climbing on from its brow, scrub. The terrain is let down under the
      patch and the patch's rim sunk into the terrain, so they meet without a seam.
      The engine paints it as rock where it is steep and as the country's own turf
      where it is not (engine crag.ts, `cragPaint`). A built `front` in the line leaves
      the rock open for its own wall, and the rock beside it is dressed sheer. The tomb
      of the Scipios was cut in the rock itself, and is drawn out with it; the front of
      the Sempronii was built against theirs, the Quirinal's "rupe tufacea sorgente a
      picco" (Lanciani 1876, p. 128), and stands at its true height. Where the rock stood and how high is the design's
      to source; its ledges and scrub are illustrative.
    - **The Circus Maximus** lies in its valley as its excavators found it: the
      street outside at about 14 m above the sea and the track about 5 m below it
      (`arena`, model.ts), the valley's floor taken down to that street in
      `ground.ts` (`RIDGES`), since the modern terrain stands up to 16 m higher. From
      46 BCE it is Caesar's, after Dionysius 3.68; before, separate timber stands on
      an open bank. What stood along its axis is attested, but not where, so the
      places are conjectural, as its `why` says.
    - **The Forum Boarium** lies at about 12 m, between two published levels (floods
      had raised it to 9 by the mid-Republic; the twin temples' platform stood at 13:
      Brock, Motta and Terrenato 2021), where the modern terrain stands 19–27 m. The
      model's water stands at about 10 m and the ancient river's lay lower, so what is
      kept is how the parts stood to each other: Portunus's precinct below the market, the
      round temple by the Tiber on a platform 2–3 m above it. Its river front is the
      tufa embankment Lanciani recorded, with the river's outline filled out to it
      where today's bank cuts in (`BANKED`, plate.ts). The second round temple, the
      bronze bull, Stertinius's arches, the harbour and what stood on the Ara Maxima
      are attested, but not their form, and are marked as guessed.
      The ways worn across the market (`MARKET_WAYS`, model.ts) are guesses too, but not
      that people crossed it: the roads from the Vicus Tuscus to the bridge and from the
      Campus Martius to the Porta Trigemina met there (Platner & Ashby, pp. 223–224). No
      source names paving on its open ground, so it is earth, muddy at the pens and troughs.
    - **The Circus Flaminius** was an open space with no edge anyone defined, so it is
      drawn as ground worn bare, painted into the plate (`trodden`, plate.ts) and faded
      out at its edges, not as a floor with a border. The travertine Augustus's age laid on
      it (Montalbano 2018, p. 145 n. 714), from 20 BCE by guess, breaks up into that earth slab
      by slab on every side but the porticoes' (`squarePaving`, paving.ts), and is worn and
      dusty in drifts. The buildings round it are
      placed together from one plan (Albers 2015, Abb. 1), so they stand true to each
      other; their notes say what the plan is good to.
    - **The south-west Palatine** is one terrace (`terrace`, monuments.ts) with the
      temples of the Magna Mater and Victory and Cato's shrine on it, placed from one
      plan (Rose 2025, fig. 5) that lies on OpenStreetMap's outlines to about a metre.
      After the fire of 111 BCE it runs out over the street on vaults with shops in
      them. The House of Livia's sunk court is drawn level: the ground is too coarse.
    - **The Saepta and the Ovile** are one piece of ground (Humm 2019, after
      Castagnoli). Both are shown set out for a vote, with a lane for each of the 35
      tribes and the raised gangways of Nerva's coin, since that is what they were for;
      the fences were movable, and the parts say that their layout is a guess.
      The Villa Publica is built from Capito's coin.
    - **The river port** takes its heights over the water from Gatti's section
      (Bernardo 2014, fig. 8), since the modern terrain there stands 5–10 m too high.
      A quay with a `landing` has the ground before its wall laid at the water
      (model.ts), so its ledge and boats stand in the river. The Porticus Aemilia's vaults are bare
      and step down to the river, as Gatti and Rodriguez Almeida reconstruct them. The
      imperial quay, its ramps and Monte Testaccio are later and are not drawn.
      Either side of the Emporium plainer quays follow the bank (`wharf.ts`): from the
      Forum Boarium's embankment for the kilometre Platner & Ashby give them, their line
      guessed. Earth tracks join both docks to the streets, and the known street before
      the Porticus Aemilia is laid. The ground behind is trodden bare, and no house, tree
      or reed stands on it.
      The earth behind them slopes from the paving to the open ground, and that edge is let
      down with the terrain, which is drawn lower the farther off it is seen from.
      The quays, boats, cranes and goods are built in `harbour.ts`. No Tiber barge of the
      Republic survives, so the barges are the size of a wreck of about 400 CE and dressed
      as a carved relief shows one; the boats and all that lies on the quays count as
      guessed, and turn to plaster with the rest when the legend shows what is known.
    - **Ground kept beside a building** (`kept`): no generated house stands on it or
      round it, as round Galba's tomb. Ground a port or warehouse wore bare is painted
      as the squares' is (`worn`).
    - **No street under a building.** Where a recorded or main street's line
      crosses a monument's footprint it stops at its edge (plate.ts), except over
      the bridges, the island and the open squares. The plate is the same in every
      year, so this is done for the buildings that stood throughout; one that came or
      went covers the street itself while it stands.
  - **The Tiber is one level surface**, a sheet of its own (engine river.ts) at the
    water's height, 3 m under the river the surface model records. The ground under it
    is a bed sunk just clear of it, and the banks rise from a narrow strand past its edge
    (`STRAND_M`, model.ts): a bank beginning at the shore would carry the water up its
    side, since the terrain's cells are about 7 m. Bridges, quays and the island all take
    their heights from it. Past the ground the model stands on, and farther out, the
    terrain paints the same river itself.
  - **Its water** is green over the channel and tawny with silt in the shallows, as the
    "yellow Tiber" of Horace was. The channel keeps to the outside of each bend and the
    silt to the inside. Streaks and ripples run along its course, which the pipeline bakes
    into model.json (`riverCourse`), and it mirrors the sky and the far bank. The sheet's
    own coordinates are small numbers, so the finest ripples hold where the plane's, in
    hundreds of kilometres, would break them up. It does not move (§7.2).
  - **Its banks** are no field's. Farmland stops along one line at their top, about 20 m
    from the water, and below it are rough grass, sedge and mud, with reeds, willows and
    poplars (riverside.ts), which the poets put by the Tiber. A market's or quay's trodden
    ground runs to its edge instead, and the Campus keeps its trees off. Where each plant
    stands is generated.
  - **South of the city the banks are lowered** to 12–13.8 m (`RIDGES`, ground.ts). The
    surface model has them at 20–50 m, on modern buildings and Monte Testaccio, and
    roads and fields there hung down a cliff. Excavated floors on both sides are lower
    still, 7–9 m, but that is under the level the river is drawn at.
  - **Bridges are built as their sources give them, and the river fitted to
    them** (bridges.ts). The plan's river is OpenStreetMap's, the Tiber inside
    its 1870s–1900s embankment walls, so a bridge scaled to it would be the wrong
    size. Each bridge stands at its sourced size over the middle of the water on
    its axis, and the river's banks are moved to meet its abutments, cut back or
    made up; the build reports how far each bank moved. Its deck clears its
    arches' crowns and comes down at 22% on ramps of its own walls to the height of
    each bank, past the river's strand, every change of grade rounded as a road over a
    hump is; the ground is made up to its paving there, and the paving's end runs under
    the ground, so it has no edge. Its footprint, which keeps the
    houses off, runs the length of its approaches. The Cestius' arch rises 0.3 of
    its span, like the bridge's surviving form: its rise is not recorded, so this
    is a judgement.
    The timber bridge the Fabrician replaced is known only to have been there, so it is a
    plain footbridge on driven piles, on the stone bridge's line and marked guessed.
    The Pons Fabricius has what its remains and P&A give it: travertine facing with
    grey stone under the arches, pilasters by the flood arch, the builder's name on
    the rings of the arches, and a parapet of bronze rails between posts with four-faced
    heads. The arches, their rings and the pier are as a laser scan measured them (Inglese
    and Maiorino 2020), who doubt that the heads stood there before the 1400s; P&A have
    them as original, and the record says both. The
    Cestius is faced the same but has a plain parapet. The Sublicius is carpentry
    (`timberBridge`): paired, sloping piles as in Caesar's Rhine bridge, the one timber
    bridge its builder describes, on low stone footings.
    The streets and roads the record leads to a bridge begin at its end as built.
    Where none reaches one, a track of trodden earth runs to the nearest, by the
    easiest ground and round the buildings: that one led there is certain, its line
    is not. A track to a bridge built within the years shown (the Cestius) is worn from
    the bridge's first year. Where a road of earth's evidence gives out in open ground,
    it is lost in the grass over 60 m (`LOST_M`, plate.ts) rather than ending square.
    The banks at the bridges are drawn at their ancient height (`RIDGES`, ground.ts):
    today's stand 5–10 m higher, on the embankments and the city's fill. No level is
    published for them, so theirs is inferred from the ground found nearest.
  - **The Tiber Island's ship** is a travertine embankment on the island's own
    shore, smoothed of the modern embankment's steps and drawn to a point at the
    prow downstream (island.ts, which gives the river's outline too, so the water,
    the ground and the wall keep to one shore), with a parapet rising towards the
    prow as a ship's sides do and the relief of Aesculapius' staff near it.
    Behind it the island is level, 5 m over the water; the embankment lays the
    island's top itself, since the terrain's cells are too coarse to hold an edge
    at the wall. The whole island was consecrated to Aesculapius, so it is grass with
    its temples on it and no houses; the ground worn bare between the bridges' heads
    and the court before Aesculapius' temple are guesses, and their notes say so.
  - **Their stone** is the one Platner & Ashby give for the window (`STONE_OF`,
    model.ts), and changes with the year where a building was refaced in it:
    marble for Saturn from Plancus's rebuilding (42 BCE), the Regia from 36 BCE,
    Venus Genetrix, the Basilica Julia, the two temples of Apollo and the round
    temple by the Tiber; travertine for the Mausoleum of Augustus and the tomb of
    Bibulus; the rest white stucco over tufa or peperino, the Republic's usual
    finish. Augustus "found it built of brick and left it in marble"
    ([Suetonius, Augustus 28.3](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Suetonius/12Caesars/Augustus*.html#28.3)),
    so the marble city is Augustan, and the model does not anticipate it: where
    an article's marble belongs to a later rebuilding (Castor, Concord, Vesta, the
    Basilica Aemilia, the Curia), it is not taken.
  - **The Forum square**, paved in Monte Verde tufa at the Sullan level and in
    travertine from Caesar's relaying (Forum Romanum, pp. 232–233), taken as 44
    BCE. Its paving lies at 13.5 m (SITAR 17854, 17890), but today's smoothed
    ground rises 11 m across it, so the square and the Comitium are cut and filled
    to that level before any site, and the buildings on it stand there. It is
    painted on the ground (`shading.ts` `forumPaving`), not laid as a slab: the
    stone of the year, close in its slabs in uneven rows along its length, and
    stains broad enough to show from farther off. Its edge breaks off slab by
    slab under earth drifted from round it, so it belongs to the ground it lies
    in. The slabs' size, wear and patching are illustrative, not a survey's.
    Joints are averaged over the ground each pixel covers, and measured from the
    plate's corner rather than in plane metres, which float32 holds only to 6 cm
    at Rome: either alone would make them beat against the screen's pixels.
  - **Through the window**, everything dated changes the model in its year. Each
    change is in its record's dates and note and its design's `phases`, with its
    sources: the archaic Castor until L. Metellus's of 117; the Comitium
    (`comitium`), rings of low tufa steps round a paved floor, until Sulla's
    curia of 80 took its north side; Jupiter's archaic temple until the fire of
    83, a burnt shell, then Catulus's rising from 81; the Largo Argentina paved
    over after the fire of 111, its older podia standing lower from then, and its
    Temple A enclosed in a ring of columns from 100;
    Caesar's rostra, curia and forum; Apollo's temple on the Palatine; the
    Theatre of Marcellus and the Mausoleum rising from 31. A
    building may be part-built more than once (Jupiter's: burnt, then rising), so
    each spell of its `condition` is shown as itself (model.ts `dates`,
    buildModel.ts).
    - A design whose site was open ground before it (`open`: a platform, an
      estate) keeps the generated houses off it in the years before; otherwise
      houses stand on a later monument's site until it is begun (Caesar's forum
      went up on the houses he bought).
    - A temple rebuilt larger keeps only its old court clear until then (`before`): rows of
      houses and lanes stand on the rest of the new one's site and go in the first year of its
      works. So at Diana's and Minerva's on the Aventine, a hill "covered with buildings"
      (Dionysius 3.43.1); the houses, the courts and the clearing are guesses. Quirinus's keeps
      its whole precinct, since the temple of 45 BCE was probably as large as the next.
    - What was researched and left out, and why, is listed in the header of
      `data/places/rome.yaml`: among them the Amphitheatre of Statilius Taurus and the
      Porticus Octavia of 168 BCE (sites unknown), the Actian arch (doubted).
  - **The aqueducts** (`aqueducts.ts`). Before the Virgo only the Marcia's arcade stood above
    ground near Rome: the Appia and the Anio Vetus ran underground into the city
    (Frontinus 1.5–1.6), and are recorded but not drawn. The Marcia is drawn for
    about 9 km, as Frontinus gives it, from Capannelle by the seventh milestone
    to the agger (Frontinus 1.7; Ashby 1935, pp. 129–148).
    - Its line joins its surveyed remains (OpenStreetMap), following
      OpenStreetMap's reconstruction of the route between them, which is tagged
      approximate. Its channel is at the levels Ashby surveyed (62.1 m at Tor
      Fiscale to 52.6 m at the Via Castro Pretorio), interpolated between them.
      Where the channel stands more than an arch's height over the ground it runs
      on an arcade; lower, on a solid wall; below ground only the spoil heaps
      round its shafts show, one every two actus (71 m, Vitruvius 8.6.3).
    - The arcade is built as Ashby measured the Republican work: arches of 5.4 m
      between piers 2.4 m wide; piers of reddish tufa; voussoirs, imposts and a
      string-course of grey peperino; spandrels of yellow tufa; the channel of red
      tufa under overhanging cover slabs.
    - It stands from 140 BCE, when the water reached the Capitol, and is shown
      under construction from 144. From 33 BCE Agrippa carried the Tepula and the
      Julia on it, "Julia topmost; next below is Tepula; then Marcia" (Frontinus
      1.19), so their channels are stacked on the Marcia's from that year. Where
      the Tepula ran before is unknown, so it is not drawn earlier.
    - The Virgo's arches cross the Campus from the Pincian's foot to the front of the Saepta
      (Frontinus 1.22), along the piers found (Ashby 1935, pp. 175–182), and are drawn by
      `virgo.ts`, the works year by year. Their size is that of the four in the Palazzo
      Sciarra (arches of 3.15 m, piers 2.5 m wide, travertine keystones); their stone and
      the channel's facing are those of the fifteen Augustan arches under the Rinascente
      (Amadasi 2022, pp. 190–191): rusticated tufa, a travertine course, net-faced walls
      tied with travertine. Bays are set out round whatever passes under, so a road or the
      stream has an arch wide enough for it, and at a bend they meet in a mitre.
    - No level of its channel in the city was found published. The height comes from the
      piers under the Rinascente, about 4 m high, on ground capped at the levels excavated
      beside them (`ground.ts`): a street of the 4th or 5th century at 16.3 m where the
      terrain stands at 21–28. The plain between the Via Lata and the hills is lowered with
      it, its edges blurred so that no cut shows. The tank at the end is a guess.
  - **The Servian Wall** (`servian.ts`, model.ts `WALL`, `wall.ts`), on SITAR's
    reconstruction of its whole course (codice PA 19694, from the surveyed
    remains, archive plans, historic maps and studies of the terrain): the middle
    of its band, following the hills' brows. Between the Capitol and the Aventine
    it runs inland from the Porta Carmentalis to the Porta Trigemina, leaving the
    river outside (SITAR, after Coarelli); the older view had the river close the
    circuit.
    - **As it was built**, from the remains and the sources: a curtain of squared
      yellowish grey Grotta Oscura tufa 3.8 m thick, on a projecting footing, laid dry in
      courses of two Roman feet (painted on, `SKIN.ashlar`: each block a little lighter
      or darker, its joints and boss drawn close in, damp at the foot and streaked by
      rain), with patches of the darker Anio tufa from 87, when the consuls "repaired
      the walls" (Appian, Civil Wars 1.66). With its parapet it stands a little over
      10 m, as at Termini. No top of it survives: the walk, the string-course, the
      capped battlements and the stairs up its inner face are a reconstruction, as
      Strabo's "wall flanked with towers" and Livy's repairs of walls and towers allow.
    - **Falling out of use** (`extent.ts` `WALL_DECAY`). It is whole while it was a working
      defence, repaired in 87 and manned in 82. After that its top wears away stone by
      stone, some stretches, each some 45 m long, sooner than others: first the merlons, a quarter of
      them by 50, half by 27 and four in five by 14 CE; then the parapet, half of it by 14; and, off
      the agger, the courses under the walk, on a seventh of its length by 14. What is left is
      ragged, with stumps, fallen blocks at the foot. Weeds root in the joints of the walk's slabs, first along its edges, and over some 80 years spread into ragged patches of earth and dry grass with a few bushes. The towers
      and gatehouses wear with the wall beside them. Dionysius found it "hard to be discovered", with only "some traces of its
      ancient structure" in several parts (4.13.5); no source dates the loss or says what it looked
      like, so both are guesses. About 150 m of it is gone by Maecenas's hall from 39 (Digital Augustan Rome,
      Domus: Horti Maecenatis 1).
    - **The Aventine's arches**: a row of openings in the wall's upper part, of red
      tufa, measured from the one that stands (Middleton 1892, fig. 20), at the
      surveyed stretch on the Via di Sant'Anselmo. They may have been for catapults.
      Their date is disputed, so they come in 87, when the consuls "planted engines"
      on the walls; battlements stand there before.
    - **The agger** from the Porta Collina to the Porta Esquilina, where the flat
      plateau gave the wall no brow: its ditch about 30 m wide and 9 m deep
      (Dionysius 9.68) and its earth bank 10 m high behind it (Middleton), with
      towers along it every ~36 m, buttresses between them of the size Middleton
      measured (fig. 18), and a road along the ditch's outer edge. The ditch is turf,
      its sides rounded. For 280 m north of the Porta Esquilina, at Piazza Fanti, it is half
      filled from 27 BCE and level and built on from 1 CE, since rooms opening on a portico stood
      there against the wall's outer face (SITAR 13926); the rest stays open. The wall lays the bank's top behind it itself, since the
      terrain's cells are too coarse to step 10 m inside the wall's thickness.
    - **Fourteen gates**, placed by their surveyed remains or SITAR's sites, and the
      Porta Flumentana where the street from the Pons Aemilius meets the wall: each
      a passage 3.6 m wide between two bastions, and behind it a court closing in
      to an inner arch, after the plans of the Porta Collina, Viminalis and
      Sanqualis. The Carmentalis has two passages and the Trigemina three, and the
      Raudusculana's leaves are plated with bronze (Platner & Ashby). Those whose site is
      unknown or disputed are not drawn. Where the drawn course would cut a building that
      stands, it is bent past it.
    - **Streets cross it only at a gate**, square to it and straight through the
      court. Routes keep off the wall and its foot, a gate no recorded road leaves by
      has an earth way to the nearest road outside, and the build stops if any line
      cuts the wall elsewhere (`streets.ts` `cutByWall`).
    - **Houses against it** (`extent.ts` `AGAINST_WALL`). The generated streets keep 3 m from its
      inner face, off the agger's bank and 12 m from its outer foot, and rows of small houses
      fill those strips as the years go. Inside, where buildings "nunc volgo etiam coniungunt"
      (Livy 1.44.4), 15% of its length off the agger has them in 133, 60% by 27 and 70% by 14 CE.
      Outside, within 320 m of a gate and on gentle ground, none has before 80, a quarter by 27 and half
      by 14 CE, thickest by the gates, for the "buildings that surround it in many places" (Dionysius
      4.13.5). No source says how deep they stood: this is only the row that touches the wall.
      The agger's bank stays open, a walk in Horace's day (Satires 1.8.15). Known buildings placed
      only roughly that would stand on it (Juno Moneta, Luna) are moved in off
      it; the wall is the better known.
  - The Tiber on OpenStreetMap's course, from above the Ponte Milvio to the
    Magliana, and the streets and roads (below) paved on the ground.
- **Generated**, seeded so every build is the same (`city.ts`, model.ts). The
  method follows procedural city modelling, and the forms follow what Rome's
  fabric is known to have been (the sources are catalogued in data/sources.yaml):
  - **Streets in a hierarchy.** The recorded streets stay. A main street runs
    from each gate to the Forum by the cheapest way over the ground, shunning
    slopes and preferring the recorded streets (Emilien et al. 2012; Galin et al.
    2011), so the main streets follow the valleys and merge as they near the
    centre.
  - **Local streets grown, not cut** (`growth.ts`). A town that grew was not
    divided from above: each lane was laid off one already there and took its
    line from its neighbours. So the lanes grow out from the Forum:
    - along every street, a block's side apart, a lane may leave it square on
      either side, those nearest the Forum first, and each may branch in its turn
      (Weber et al. 2009);
    - a lane follows one field of directions over the city (Chen et al. 2008):
      along the contours where the ground slopes, and elsewhere square or parallel
      to the streets round it. So the blocks of a quarter line up and the
      quarters turn with the hills;
    - lanes snap to streets and junctions near them, and carry on across a street
      opposite one another, so streets cross rather than meeting in staggered
      ends (Weber et al. 2009; Courtat et al. 2011); about a third of dead ends
      are kept as blind alleys;
    - the excavated pieces of street that belong to no recorded street (SITAR) are
      laid first, so the lanes pass where streets were found.

    Blocks are what is left between the streets: 32–42 by 55–80 m in the valleys
    (Cosa's and Pompeii's), larger on the hills, shallower terraces on a slope.
    The main and recorded streets are 7 m wide, the lanes 3–4.4 m, and a lane
    rising more than 1 in 8 is a flight of steps. Rome was "casually built upon …
    rather than regularly planned" (Livy 5.55), with "narrow, twisting lanes"
    (Tacitus, _Annals_ 15.38); Pompeii's streets are mostly 2–4 m wide (Poehler
    2017).

  - **Plots from the street to the middle of the block.** Every 2 m of a block
    belongs to the street frontage nearest it, so a plot runs back to the middle
    of the block, up to 26 m: the block is split between its streets as a
    straight skeleton splits it (Vanegas et al. 2012), and is built solid.
    - **A corner plot is one plot**, belonging to the street that matters more,
      as Conzen's town-plan analysis finds; and **plots come in series**: along a
      street a run of two to seven plots is of one width, then another run
      begins.
    - **Ranges, not solid blocks** (`shaped`), from how the rooms were lit: one or
      two rooms deep from the street or a court. A building of flats is a range on
      the street 7–10 m deep, with a wing 4–8 m wide running back at one end, or at
      both round a court, or a low lean-to along its back; a wing as high as the
      range meets its roof in a valley. A quarter of those on plots 12–17 m deep are
      one mass. A plot under 12 m deep is built to its back, as the rows of shops with
      rooms over them of the Via Anicia plan and of Cicero's letters. Three in ten
      runs of plots over 20 m deep are one building round a closed court, the
      courtyard blocks of the Marble Plan. How the inside of a Republican block was
      used is not recorded; this is inference from how rooms were lit, the Marble
      Plan two centuries on, and Pompeii.
    - **Added to piecemeal.** A third of the buildings of three plots or more stand a
      storey higher or lower over part of their length.
    - **Corners** are hipped where a building turns into a side street; its wing, if
      it has one, stands along that street.
    - **Great houses** (`greatHouse`) stand in every area, as many as its profile
      gives (below), and one at each excavated site. Their plots are placed first,
      whole rectangles 15–23 m wide and 22–38 m deep wherever one fits behind a
      street, and the other plots take the frontage between them: cut back from a
      ragged block, a plot is seldom deep enough for a house. Each is laid out as
      the houses of Pompeii are: a two-storey range on the street; an atrium, up to
      half as long again as it is wide, its roof falling inward to an opening about
      a third of its width (Vitruvius 6.3.3–6), between lower wings of rooms; the
      range of the tablinum; and, where the plot is deep enough, a garden with a
      colonnaded walk on three sides, its columns about as high as the walk is wide
      (6.3.7). A shallower plot has a small garden or none, and a house on a small
      plot is a range and a lower wing, or one plain building with a yard. A great
      house stands on one level, a terrace on sloping ground. The sizes are inferred
      from Pompeii and the blocks.
    - **The ground behind the frontages is built over too** (`infill`): back rooms
      and workshops of one to three storeys, each in the largest rectangle that
      fits and beside a light-well, until only the area's share of a block is
      open: 6–12% where it is crowded, 18–25% on the looser hills. The gaps between
      buildings come to near a fifth of any block, so the crowded areas stay at that and
      differ from the looser ones mostly in height and houses. The
      shares are inferred: Rome was so short of ground that it built upward
      (Vitruvius 2.8.17). The Palatine's top keeps its open ground.
    - **Work yards** (`WORK_YARD`): in three blocks in ten the middle, an eighth to a
      quarter of the block, is left open behind the shops. The Marble Plan has such
      "large, irregular spaces" in the Subura, which "may have been work areas, perhaps
      open to the sky, with small shops in front" (Stanford Digital Forma Urbis,
      fragment 10abcde). The plan is Severan, and the shares are guesses.
    - **Small baths** (`BATH`): 43 stand among the houses, 210 m apart or more, on plots
      17–27 m by 17–25. The Republic's baths were "small, dark, for-profit establishments"
      (Kontokosta 2019, 45), known at Rome from Plautus' day, but no remains or plan of
      one has been found there. How many there were is a guess. Agrippa's 170 in 33 BCE
      (Pliny, _Natural History_ 36.121) is no count to go by for the years before, since
      it may be of free admissions and not of buildings (Fagan 1993).
      The parts of each are sourced and their arrangement (`bath.ts`) is ours: shops on
      the street, as before the Balneum Surae on the Marble Plan (fragment 21); a warm
      and a hot room side by side on one furnace, a third as broad as long, with a
      niche for the washbowl under a window (Vitruvius 5.10.1, 4); vaults, half of them
      under tiled roofs on timber as at Fregellae and half of masonry left to show (5.10.3);
      slits for windows, "tiny chinks" as in Scipio's bath, dark "according to the old
      style" (Seneca, _Letters_ 86.4, 8); a round sweating room with a bronze disc in
      its open crown (Vitruvius 5.10.5) where the plot allows, as in Pompeii's Republican
      Baths; and a yard with the furnace, its wood and a well.
    - **Shrines of the crossroads** (`shrines.ts`): 58, 125 m apart or more, where lanes
      meet the main streets. Dionysius (4.14.3) has them "erected in every street", and
      Pliny (3.66) counts 265 crossroads of the Lares in 73 CE, in a larger city and after
      Augustus' reform; the number before it is a guess. Most are a plastered masonry altar against
      the side of a corner building, under a painting of two Lares and two snakes or a
      niche, as at Pompeii, and on Delos before 69 BCE (Stek 2009; Bakker 1994). Some
      are a square travertine altar with a low wall and a column, after the older
      altar at S. Martino ai Monti and the wall and column an Ostian inscription
      records; some a two-columned chapel of the Compitum Acilium's size, in stucco. The
      two crossings where Digital Augustan Rome has a shrine older than the reform
      come first.
      **None blocks a way:** those standing free keep off the main streets' carriageway and
      the lanes, 2.6 m from any shop front and out of the gates; an altar on a wall leaves 2.4 m of its lane
      clear.
    - **The marble shrines of Augustus' neighbourhoods** (`renewed` in shrines.ts): four in
      five of those standing free and two in five of those on a wall are made anew in marble in
      a year between 7 BCE, when he gave the wards officers of their own (Suetonius, _Aug._ 30),
      and 3 CE: which and when are guesses. Three have records and stand where they were found
      (`compitum` in the engine's shrines.ts): the Compitum Acilii of 5 BCE, the statue of Mercury
      of 10 BCE by S. Martino ai Monti with the old altar kept behind it, and the vicus
      Aescleti's altar of about 2 CE. They stand in the street, so the streets are not laid out
      round them and the ground under them is not levelled.
    - Left out: small squares, for which there is no evidence to place any; baths on
      a grand scale, before Agrippa's; and the woollen dolls hung at the shrines, which
      were for the festival only.
    - A tree stands only in a great house's garden or open ground of 150 m² or
      more: a light-well is not a garden, and the people of Rome grew "images of gardens" in their windows
      (Pliny, _Natural History_ 19.59).
  - **Buildings, not lots.** A run of one to five neighbouring lots of flats along
    a street is one building, as the blocks of flats on the Marble Plan take
    several shops' frontage. A building has one finish and one weathering of its
    tiles, and a low tiled roof with its ridge along the strip. Most run 12–24 m
    along the street, 15–28 m on a main one, and one in eight 28–36 m
    (`ROOFLINE_M`), and one is set higher or lower than the one it touches, so a street reads as
    many buildings put up at different times. The lengths are a guess.
    - Heights follow a smooth pattern across the city, some 200 m across, within
      the area's range; buildings on a main or recorded street stand a storey
      higher. Nearly half of all buildings stand a storey above or below that, as
      neighbours built and raised at different times do.
    - Three in ten of the taller blocks of flats hang a timber balcony over the
      street; which ones is generated.
    - A building on a slope steps with it: where the ground rises more than 2.2 m
      from a plot's street to its back, it is two or three parts, each on its own
      ground. A part's floor is at the middle of its front; up the hill its walls are let
      into the slope, and it gains a storey or two where the ground would reach its
      eaves; down the hill they stand on foundations. Where its street climbs more than
      a metre from the middle of its front it has no shops. A great house keeps one level, its
      street's.
    - A storey is 3 m over a 3.8 m ground floor of shops.
  - **Areas** (`pipeline/src/rome/areas.ts`). The ground inside the wall is divided
    between nineteen areas, the hills, the valleys and parts of them, each point to
    the one whose line runs nearest; no source draws their edges. Each has a profile:
    storeys, open ground, the share of great houses, and how well its character is
    known, with its sources beside it. The sources say who lived where, never how
    many, so every number is inferred.

    | Area                           | Storeys                | Open | Great houses | Known  |
    | ------------------------------ | ---------------------- | ---- | ------------ | ------ |
    | Palatine, top                  | 1–2                    | 30%  | 92%          | high   |
    | Palatine, slopes               | 2–3                    | 15%  | 40%          | medium |
    | Round the Forum                | 2–4                    | 10%  | 30%          | medium |
    | Velia                          | 2–3                    | 15%  | 40%          | high   |
    | Carinae                        | 2–3                    | 18%  | 40%          | high   |
    | Subura and Argiletum           | 3–5                    | 6%   | 6%, smaller  | medium |
    | Velabrum                       | 3–5                    | 8%   | 3%           | medium |
    | Capitoline, slopes             | 2–3                    | 12%  | 5%           | guess  |
    | Cispian                        | 2–4                    | 10%  | 15%          | medium |
    | Oppian                         | 2–3                    | 18%  | 12%          | low    |
    | Esquiline, inside the agger    | 2–3                    | 12%  | 6%           | low    |
    | Viminal                        | 2–3                    | 18%  | 15%          | medium |
    | Quirinal, south                | 2–3                    | 25%  | 30%          | medium |
    | Quirinal, north                | 2–3                    | 20%  | 12%          | low    |
    | Colosseum valley               | 2–4                    | 12%  | 8%           | low    |
    | Caelian                        | 2–3, one in 25 of five | 22%  | 12%          | low    |
    | Aventine                       | 2–4                    | 12%  | 8%           | medium |
    | Little Aventine                | 1–3                    | 25%  | 3%           | guess  |
    | Circus valley, Piscina Publica | 2–4                    | 12%  | 2%           | guess  |

    The share of great houses is of the places along the streets where one fits. Flats
    stand on lots 6–11 m wide in the valleys and 7–13 m on the hills; Cicero's Rome is
    "raised up and hanging" on its upper floors (_De lege agraria_ 2.96). Low ground
    near the river has warehouses.
    - **Hills of houses in gardens** (`extent.ts` `LOOSE`). The profile's open share only holds
      back building behind the street fronts, which alone roof some three fifths of the ground, as
      in the Subura. Where the sources have a hill loosely built, its streets and plots are laid
      out in full and the houses on them come in an order, each once the year's share of roofs
      reaches it; the other plots are open ground (below). Shares of the ground roofed, all guesses:

      | Hill                                    | 133 | 80  | 50  | 27  | 14 CE |
      | --------------------------------------- | --- | --- | --- | --- | ----- |
      | Quirinal north, Viminal                 | 35% | 37% | 40% | 42% | 45%   |
      | Viminal's crest, Little Aventine        | 30% | 32% | 34% | 36% | 38%   |
      | Caelian, Quirinal south                 | 42% | 44% | 46% | 48% | 50%   |
      | Caelian, east of the Porta Caelimontana | 0%  | 0%  | 0%  | 0%  | 35%   |

      "Large intramural areas of both the Quirinal and Viminal were free of dense urban
      development" (Digital Augustan Rome, Continentia). The build stops if a share is missed by
      more than three points.

    - **What the open plots were used for** (`plots.ts`). No source says, so it is generated from uses
      attested in Roman towns: vegetable beds on a third of the plots, yards with a shed and a woodpile
      on a quarter, fruit trees and olives, vines, and rough grass. Neighbouring plots often share
      a use, as one holding. Beds laid out round paths come only beside a great house. Pompeii, the
      town whose open ground has been dug, had nearly twice as much of it under food as under pleasure
      gardens (9.7% and 5.4%, Jashemski's estimate, in Venner 2022).
    - **The Caelian's east** was tombs and open ground until a street with a row of shops over 40 m
      long, under Augustus. Digital Augustan Rome puts them "well outside the Servian Wall", but
      calls the wall's course over the hill hypothetical; SITAR's, which is drawn, takes them in.
      The ground has no houses to 27 BCE either way. Until then it is drawn as holdings
      under vegetables, vines, fruit trees and grass, shared out as the suburbs' are (below): an
      inference from its being open ground inside a city, not a record. A lane is worn only in years
      houses stand along it, so no street plan shows before there are streets.
    - **The Caelian is disputed.** Platner & Ashby have it "thickly populated during
      the republic" (p. 89); Digital Augustan Rome finds its density can only be
      guessed at, and moderate. The model follows the second, the later, which gives
      its reasons.
    - **Excavated houses.** SITAR records 21 houses inside the wall that may have stood
      in the window (`data/geometry/rome-houses.geojson`). A great house stands at
      each, or on the nearest plot within 30 m, but for two with no room: one under the
      Palatine (8309) and one north of the Forum (12517). That there was a house there is evidence; its plan and size are
      generated, and it stands through the window whatever year the find is dated to.

  - **What stands in the streets** (`pipeline/src/rome/furniture.ts`,
    `packages/engine/src/rome/street.ts`), drawn only close in, from Pompeii's
    streets (Mau 1902) and what the texts say of Rome's. All of it is generated:
    - **Shops** open to the street under a timber beam, four in ten with a masonry
      counter across part of the opening, so that customers could buy from outside,
      often with jars set in it and little steps for cups at one end (Mau 1902). Each
      opening is seen into (`shopPaint`): a plastered room with a doorway to one behind,
      and in some of them shelves and standing jars. What a shop holds is illustrative.
      Only a front on a street, a square or a public building has them: a wing, a range
      behind a court, the upper steps of a building on a slope and a row under the city
      wall have windows alone.
    - **Stairs** to the floors above have street doors of their own between the shops
      (Livy 39.14).
    - **Upper floors** stand out over the street on one block of flats in seven, as at
      Pompeii's House of the Hanging Balcony. They are few because Rome's censors
      pulled down what projected into public ground (Livy 39.44).
    - **Basins** of water stand at the corners of the main streets, 70 m apart or more:
      a quarter of them throughout, the rest from 33 BCE, when Agrippa added 700
      (Pliny, _Natural History_ 36.121).
    - Left out: arcades along the streets, which came with Nero (Suetonius, _Nero_
      16.1); raised walks along the streets, which are Pompeii's (Mau 1902): the censors
      of 174 BCE contracted for raised footways (Livy 41.27), but perhaps only outside
      the city; outside stairs; awnings; and shop shutters, which Mau has at Pompeii but
      Ellis (2018) finds spreading mostly under the empire.
  - The houses are plainer than the known buildings: walls in a narrow range of muted
    colours under one terracotta. Their finishes (`packages/engine/src/rome/finish.ts`)
    are after what Vitruvius says of Rome's own walls, and how common each was is a
    guess: about three in four are stucco; one in six is rubble left bare, small irregular
    stones set in mortar ("opus incertum", 2.8.1); and one in twelve has stucco fallen from
    the rubble, at the foot, the corners and the eaves more than elsewhere, drawn only
    close in, as from farther off the patches look like stains. Four in ten rows of shops
    have piers of squared stone between them ("piers of stone", 2.8.17). Atrium houses are always stuccoed.
    - Left out: the fine cracks in stucco over the posts of wattle and daub (2.8.20);
      net-faced walls, "used by everybody" in his day (2.8.1) but not through the
      whole window; burnt brick, which he names in tall buildings (2.8.17), for want of
      evidence of how early it was common; and mud brick, too thick for the city's
      walls (2.8.17–18).
  - The monuments, the Forum, and ground too steep or wet are kept clear; so are
    the Capitol's summits and the Asylum, sacred ground where nobody lived (Livy
    6.20.13), and the Forum Boarium, the cattle market.
  - Rows of houses step down the slope from the Asylum to the Forum until the fire of
    83 BCE, on the site of the Tabularium: older buildings stood there "on multiple
    levels along the slope of the hill" (Musei Capitolini), of which only floors
    survive.
  - About 34,800 lots in all, some 11,800 of them behind the frontages and 800 of them gardens, besides
    3,700 open plots and some 1,660 plots of the holdings outside the wall and on the Caelian; a lot is one part
    of a building, a range or a wing, and a great house is seven to a dozen; some 800 of them have an atrium. The
    regional catalogues of the 4th century CE count some 46,000 blocks of flats and
    1,790 houses in the imperial city.
  - **The suburbs laid out in lanes** (`QUARTERS` `roofed` in model.ts): outside the Porta Esquilina
    south of the Labicana, on the Caelian by the later Lateran, in the valley under the
    Pincian, and outside three gates on the south. Lanes grow from the roads as in the city, with low houses along them, some round a
    court, and between and behind them the holdings below. Each is filled to a
    share of its ground under roofs, nearest the city first but for a draw that scatters them, and
    the build stops if the share is missed. All the shares are guesses; the Subura has some 60%:

    | Suburb                   | 133 | 80   | 50   | 27  | 14 CE |
    | ------------------------ | --- | ---- | ---- | --- | ----- |
    | South of the Labicana    | 3%  | 4.5% | 6%   | 11% | 20%   |
    | Caelian, by the Lateran  | 0%  | 0%   | 0%   | 0%  | 13%   |
    | Valley under the Pincian | 5%  | 7%   | 7%   | 8%  | 12%   |
    | Porta Raudusculana       | 1%  | 2.5% | 5%   | 8%  | 17%   |
    | Porta Naevia             | 0%  | 0%   | 2.5% | 6%  | 17%   |
    | Porta Caelimontana       | 0%  | 0%   | 0%   | 0%  | 18%   |

    The last three are the least sure. Dionysius has the suburbs "many and large", so joined to the city
    that none could tell where it ended (4.13.3–4), but nothing dug shows houses at these gates in these
    years, and Digital Augustan Rome leaves much of the ground there blank for want of evidence. They
    are close-built at the gate and thin to gardens (`GATE_SUBURB`).

    A third of the plots by a road are left to the tombs that lined it.

  - **The worked ground between the lanes** (`holdings.ts`), in these suburbs and on the open east of
    the Caelian. Land by a great city was worth working, and Varro has it pay to grow gardens there
    "on a large scale" (_On Agriculture_ 1.16.3), so it is shared out edge to edge.
    - Each block between lanes is halved again and again, along the lane or back from it, into
      holdings of some 1,700 to 4,800 m² and then plots of 280 to 950 m². So plots run back from a lane
      and share their sides, and the largest blocks have a path through them. A cut goes round a
      house where it can. Some nine tenths of the ground is plots; the rest is paths and boundaries.
    - Most plots of a holding grow one thing, worked one way. One in three holdings or so has a thatched
      hut. A plot gives up a house's ground in the year the house comes.
    - Varro lists four things to bound land with (1.14): a live hedge, a bank and ditch, which he has
      along public roads, posts and rails, or a wall. Land with none of them he has marked by trees
      (1.15; Cato 6.3). So half the holdings are open to their lane and two thirds to each other, behind
      a margin of grass, some with trees along it: elms, drawn as the oaks are, and a few cypresses. The
      rest have one of the four, with a gate to the lane. A hedge is a row of bushes of uneven size, thin
      in places. A bank is drawn without its ditch, since the ground is not cut for it.
    - Outside the Porta Esquilina a few holdings are dug for sand until about 50 BCE, as Cicero and the
      quarries found there have it (research/city-extent.md).
    - The use, the fences and the trees are attested for such land; no plot, line, size or share here
      is. No garden plot has been excavated on this ground that the sources read record.

  - **The lanes outside the wall** (`network.ts`), in these suburbs, across the river, in the
    quarters round the theatres and in the Emporium. A suburb's oldest are the tracks between the
    fields it grew over; the rest leave them and the roads, never at a sharp corner. Lanes that reach no road are given a way to one, round
    what stands between. Then each is worn only where somebody walks: from every house, from the year
    it stands, by the shortest way to a road. So a lane ends at its last house, comes with its first,
    and is trodden broader the more houses go by it (by 0.6 m less to 0.7 m more a side, a guess).
    Roads of earth and lanes go down through the streams they meet, no bridge over any being
    recorded. Only the roads are known; all the lanes are generated.
    - **Shortest ways** (`paths.ts`). In the quarters round the theatres and by the river each
      house's path takes the cheapest way to a road over a 2 m grid: a lane costs least, open
      ground 15% more, a yard 70% more, and no house can be crossed. Houses are taken as they
      were built and follow what is already worn, so paths run together, none turns back on
      itself, and none moves when a house is added. A lane between two paths is walked as well if
      the way round is over twice as long and the ring they make is 130 m or more, the way along
      a road not counted, unless it keeps close beside one of them: so none leaves a sliver of
      grass or only comes back to its road. Dead ends of a few strides are not drawn. A path goes round a house's plot in the years before it is built
      too. All guesses at where people walked. Lanes between hedged plots turn where the hedges do.
    - **Bare ground between the houses** (`wear.ts`). Round the theatres and by the river, where
      houses stand wall to wall, the ground is trodden bare to 4 m from their walls in the years
      they stand, and grass has it back by 9.5 m (guesses), so deep yards keep some green. The
      suburbs that thin out into gardens keep their turf and have lanes alone.

  - **The suburb on the country's plots.** A thinner suburb lines the roads out
    of the gates. A suburban building takes a plot of the fields (fields.ts
    `plotAt`): its front at the plot's road end, the rest left to its crop, so
    the buildings keep the plots' lines and face the roads. Within ~320 m of a
    gate (700 m along the Appia, for the shops Cicero's flood swept away, Letters to
    Quintus 3.7.1) they are rows of shops, among them houses; then houses and workshops;
    beyond ~650 m farms with their yard to the road. Neighbours tend to be of a kind. A shop is two
    rooms deep, some rows stand under a portico, some shops have a floor over them and some a yard
    behind with its stock, as in the row dug outside Pompeii's Herculaneum gate, with a bronze
    caster among the shops and a tomb at its end (Zanella and others, _Chronique CEFR_, 2017): a parallel
    from another town and a little later, not evidence for Rome. A house is a range on the road
    with a wing or two round a small court; a workshop a shed along a walled yard. Behind most is
    worked ground, of the uses above. Their plans and sizes are guesses. A house and its yard stand on one
    level, so no slope comes up through its garden. In the Emporium
    (model.ts) blocks hold the kinds a
    river port's warehouse quarter had on the Marble Plan and at Ostia:
    storerooms round courts, long ranges, timber and stone yards ("inter
    lignarios", Livy 35.41.10). Storerooms have a door each on their court or yard, and one high slit
    for light; a court has a gateway and, where there is room, porticoes, as the Horrea Galbana's had
    colonnades. The blocks lie on two grids, as the walls
    Lanciani mapped do (_Forma Urbis_, sheet 40): square to the Porticus Aemilia, and, south-east of
    the street behind it, square to the Horrea Galbana, some 15° round. Each block stands on one level,
    built up a little over the low side of a slope and cut into the high side; where the ground falls
    more than 5.5 m under it, it is made smaller or left out. Until its warehouse comes, a block's ground is a
    yard, a garden or rough grass: a guess. Between them, where a building stands to use them, run streets of worn earth
    (Lanciani shows stone paving on two of them, but nothing dates it), with broader ones along both sides of the Porticus: the one behind it, towards the
    Horrea Galbana, was "a major artery" (Digital Augustan Rome, Emporium). The timber, stone, jars,
    sacks and carts in the yards are generated. No building comes within 8 m of a road's line, 6 m of an earth way's (round the docks, from the bridges and gates) or
    3 m of the middle of a field lane,
    and tombs stand 7.5 m back. Which plots are built, and as what, is generated:
    illustrative, not of any building.
  - **The city growing** (`GROWTH` and `GROWN` in model.ts), read from the texts,
    the modern literature and SITAR's dated remains of houses, warehouses and
    tombs (queried from its WFS). Each generated house and tomb has a first year
    as well as a last; a stretch of suburb has a share built that rises with the
    year, and each try draws one number, built from the year the share passes
    it, so a house once built stays. Every share and reach is inferred; the
    direction of each change is sourced:
    - **Inside the wall** the city was full by 133: private houses of the 2nd
      century BCE are found in every quarter excavated (SITAR), and Livy has
      three-storey blocks in 218 (21.62.3). Nothing there is thinned, except the hills
      of houses in gardens (above), which fill slowly, the
      Capitol's slopes, half of whose houses come only after the priests' land
      was sold in 89 BCE (Orosius 5.18.27), and Caesar's forum, whose houses go
      when the land was bought in 54 (Cicero, Letters to Atticus 4.16.8). Heights
      do not change with the year: the texts show blocks growing taller but give
      no numbers by date.
      Ground an earlier building stood on, beyond its later site, has no house until
      that building goes: behind the old Curia, until Sulla's of 80.
    - **Outside it** the texts that describe a suburb without a break are
      Augustan (Dionysius 4.13.3–5; Strabo 5.3.7–8); the law of about 45 BCE
      speaks of "continuous habitation" within a mile (Tabula Heracleensis). The
      suburb was "less evenly distributed" than a ring (Digital Augustan Rome), so
      it grows road by road where the remains put it: the Appia's first mile; the
      Emporium filling with warehouses, from a fifth of the roofs its blocks have room for
      in 133 to nearly nine-tenths by 50 and all of them by 14 CE, on trodden ground; outside the Porta Esquilina and along the Labicana and
      Praenestina; houses by the Porta Collina, but tombs only along the Salaria,
      Nomentana and Tiburtina; across the river a small quarter at the Pons Aemilius
      (below); the valley between the Quirinal and
      the Pincian, where fine floors were found some 250 m from the wall and from any
      known road (SITAR 2091, 2040), so its houses stand loose among gardens. The Campus west of the Flaminia is
      left open to the road's edge (Caesar's plan to build over it came to nothing: Cicero, Letters
      to Atticus 13.33a.1), and so is the Caelian beyond the wall by its gate. From 27 BCE to 14
      CE it fills only where SITAR has houses or stores that begin then: south-east of the Porta
      Esquilina, ground of sandpits until about 50 BCE (Cicero, Pro Cluentio 37; SITAR 3335), where a house
      "edificata in età augustea" was the first on its ground (2945);
      under the later Lateran (3877); in the valley by the Pincian (1989); and along the Campana,
      where the warehouses start (6025, 6027). SITAR has none on the Appia or by the Porta Collina,
      so the shares there stay.
    - **The vicus Aescleti** (`vicus-aescleti` in `QUARTERS`), by the river west of the Circus
      Flaminius, had officers and a shrine, and a street the shrine faced (Digital Augustan
      Rome). The street is drawn as trodden earth for some 200 m, and a few dozen houses along it
      from 27 BCE. No house has been found: that there were any there is inferred, and how many
      and from when are guesses. The portico of the 2nd century BCE across the street is not
      drawn, its length being unknown.
    - **Beside the aqueducts** small trees stand close to the arches until 11 BCE, when the
      senate found the routes "encumbered with tombs and edifices and planted with trees" and had
      fifteen feet cleared on each side (Frontinus 2.127). Which and how many are guesses.
      Houses and tombs keep 5 m off in every year.
    - **Across the Tiber** the ground was half rural and thinly lived in until Augustus,
      with building picking up in the late Republic (De Cristofaro, Di Mento and Rossi
      2017, pp. 4–6), and the quarter by the bridge "rather modest" (Digital Augustan
      Rome, Continentia). So it is one small quarter (`transtiberim` in `QUARTERS`,
      `TRANSTIBERIM` in areas.ts), mostly one or two storeys high, on the fork of the Aurelia
      and the Campana at the bridge's foot: houses along the streets, gardens behind
      them, growing out from the bridge, from half its reach in 133 to all of it in 27. The lanes are worn in the turf from
      the houses to the roads (`network.ts`); one passes a piece of basalt paving found under the
      Via Anicia (SITAR 27530), its line beyond that piece guessed. The quarter's limits, lanes
      and houses are generated, but for the house under S. Cecilia, a record of its own
      (`domus-sub-s-caecilia`): its atrium is set out from the walls and columns SITAR
      maps, the rest of its plan guessed. No large building there has a flat roof, by
      guess. Market
      gardens and fields come up to its edge, which follows their hedges: garden ground has been dug some
      600 m west of the quarter (SITAR 26809, of 400–201 BCE; 26811, Augustan), and Cicero thought of
      buying gardens there (Letters to Atticus 12.19). Its tombs begin where the houses
      end, with farms and country houses among them. The warehouses, mills and tall blocks
      Trastevere is known for are the empire's, and are not drawn.
    - **The tombs** along the roads thicken, ×0.4 of the most in 133, ×0.6 by
      80, ×1.0 by 45, as SITAR's dated tombs within 4 km do (17 before 133, 45 in
      133–81, 58 in 80–28). Those of 26 BCE to 14 CE (`LATE_TOMBS`) fill gaps between the older
      ones, about two for every five of theirs tried, half of them houses for urns, some showing
      only a low vaulted entrance over a room underground.
    - **The types of tomb** (pipeline `tombs.ts`, drawn by the engine's `tombs.ts`) are
      ones found along these roads, in the sizes and stones they were found in, and from
      the years they were built: squared blocks of peperino, some with limestone pillars
      at the corners or a Doric frieze (SITAR; the Appia's "Sepolcro Dorico"); giant
      altars with rolled bolsters, and block fronts with a door between carved shields or
      with the dead in relief over it (by the Via Statilia); walled plots; from 80 a small
      temple front on a tall base with statues in it (Corrado, Prieto and Goldman 2023);
      and from 50 drums under a mound of earth (Gerding 2002) and small urn-houses of
      net-faced concrete, stones marking their plots. The stone is left bare, as they are
      recorded. The mix of types leans on SITAR's counts. Which stood where, what the
      lines of letters say and what stood on the flat tops are not known; the letters
      are only marks, and the tops are left plain.
  - None of it is a claim about any building. The records, the inspector and
    search know only the monuments.
- **The country round the city.** The land outside the wall was farmed hard, and
  the model shows it as farmland, gardens and tombs, not woodland
  (`pipeline/src/rome/fields.ts`, `packages/engine/src/rome/fields.ts`). It is
  painted on the ground, so it stays quiet under the model, with a little of it
  raised close in. It reaches ~1.35 km beyond everything on the plan and thins
  out plot by plot into the map's ground. It shows only once the model stands
  (see **Zooming in** below).
  - **Known**: the gardens and groves the sources place (kinds `garden`, `grove`
    and `cemetery` in rome.yaml): Lucullus' on the Pincian, Caesar's across the
    Tiber, Sallust's, Maecenas' on the Esquiline over the old burial ground, the
    groves of Furrina and the Camenae. Their outlines are drawn by hand from the
    bounds their sources give (`data/geometry/rome-grounds.geojson`), and are
    approximate. Each stands for its own years. Pompey's gardens, which nobody
    can place, are a point only. What is on them follows the sources, and how it is
    laid out is illustrative:
    - **Gardens** are cut by walks into quarters of planes and pines, laurel and
      myrtle, violet beds (Horace, _Odes_ 2.11, 2.15), cherries (Pliny 15.30.1) and
      lawn. Lawns, planes and laurels run together, so the squares do not read as a
      chequerboard. Nothing is clipped: Pliny makes that a fashion of Augustus' time
      and after (12.13, 16.60.1). The pipeline plants the trees by the rule the
      shader paints the quarters by.
    - **The burial ground** is rough grass, bare earth, weeds and bones (Horace,
      _Satires_ 1.8.10–22), its graves of every shape, size and age, crowded in some
      parts and few in others (Lanciani, _Pagan and Christian Rome_, ch. 6), with
      wild figs and cypresses among them (Horace, _Epodes_ 5.17–18).
  - **Generated**, seeded, following what the sources say the land near the city
    was used for (Varro, _On Agriculture_ 1.16.3; Cato, _On Agriculture_ 7–8;
    Morley 1996, ch. 4):
    - **Lanes and plots.** Blocks between lanes (a Voronoi of jittered points
      ~230 m apart) face the nearest road, and are cut into strips running back
      from it, so every plot has a frontage: 12–26 m wide near the city, 35–80 m
      far out. The distances to the lanes and hedges are stored signed, so the
      line crosses zero between texel centres and draws unbroken however close
      the camera comes; an unsigned distance on a 4 m grid would break a 3 m lane
      into dashes. Where a block's edge cuts its plots short the hedges' distance
      falls to zero on it too, so no line is drawn beside it, and a scrap of a plot
      too small for the grid is left to the hedge.
    - **What each plot grows** is drawn by distance from the wall: market gardens
      and orchards close in, vines and olives in the middle ground, grain,
      fallow and pasture beyond. Vines and olives take the slopes, meadow the
      Tiber's flats, scrub what is too steep to plough. Half the plots of a block
      share its main use, so a farm reads as one.
    - **Summer**, as the model's light is: the grain ripe or cut, the pasture
      dry, the gardens, vines and meadows green; vine rows, olive and fruit-tree
      grids and furrows each fading to its average colour when too fine to draw.
    - **Raised close in**: olives and fruit trees on the painted rows, within 1.6
      km of the wall; farms; and tombs along the roads out of the gates,
      thickest near the gates (burial in the city was forbidden: Cicero, _Laws_
      2.58; Purcell 1987), built as the types found there (§7.7, the city growing).
    - **The farms** (pipeline `farms.ts`, `settle` in model.ts; the engine's `farms.ts`
      draws their ground) are built to the plans of the nearest ones excavated, since none
      within 10 km of Rome could be read with its plan and measures: a single range about
      11 by 5 m (Monte Forco); a row of rooms with a walled yard and a shed (near Luna);
      two long ranges either side of a narrow court (Sambuco, Posta Crusta); a square of
      ranges round a court, with a porch (Selvasecca); and a thatched hut in the fields
      (San Martino). Each stands on trodden earth with a track to its lane, and may have a
      threshing floor and straw stacks. They are sited as the farm writers advise: on ground
      higher than what is round it, off the river's flats, looking south-east or down the
      slope, near a lane and not on it (Varro 1.12, Cato 1, Columella 1.5.7), about 10 a
      square kilometre by the city down to 5. The mix of kinds, how many there were so near
      the city, the heights, the colours, the hut's four-sided roof and which stood where are
      inferred or guessed.
    - The south of the Campus Martius, round the Circus Flaminius, was "a zone of
      urban grandeur" by the 2nd century BCE (Digital Augustan Rome), and is worn earth
      with grass in patches: beaten earth and gravel lay at the Largo Argentina
      (Sovrintendenza Capitolina) and is argued for the Circus (Montalbano). Between
      them, and where it gives way to turf, about the Corso Vittorio Emanuele, it is our
      inference. It lies as one plain at about 15 m with the Forum Holitorium,
      which is inferred: no level of the Circus is published, but the ground round it lay at 11 to 14 m
      (`RIDGES`, ground.ts). Its roads are trodden earth, argued from the buildings beside
      them (Vitti 2010; de Caprariis 1992; De Stefano 2017). Behind the temples of the
      Largo Argentina their paving breaks up into bare earth as far as Pompey's portico
      (`paving.ts`), since no edge of it is known; the two are not joined. Houses stand where they are attested:
      the Pallacinae (Cicero, Pro Roscio 18), the site of Caesar's theatre until he
      cleared it in 44 (Cassius Dio 43.49.3), and by the Porta Flumentana (Livy 35.21).
      Three more quarters are guesses from less: warehouses between the Circus and the river,
      where the Marble Plan shows them beside Castor's temple in the empire (`circus-river`);
      houses along the Capitol's foot, on ground mostly built up by the middle Republic
      (`campitelli`); and round the Porticus Philippi, since other structures stood hard by the
      porticoes by the late 1st century BCE (`philippi`).
      The Pallacinae's begin in 88 BCE, since no source shows the quarter before
      Sulla's time. When the first stood on the theatre's site is not recorded, so
      those of 133 there are our inference. Each is laid out as the city inside the
      wall is, one or two storeys high along crooked lanes, and
      grows outward from the city's side (`QUARTERS` in model.ts); the lanes and houses
      are generated, and none stands for a known street. The Pallacinae's lanes often meet at
      a slant and its corner plots are wedges (`ASKEW`), since it fills ground between the
      Circus Flaminius' line, the Flaminia's and the Capitol: a guess, after the slanting streets
      and blocks of the Subura on the Marble Plan (Stanford Digital Forma Urbis, fragments 10g and 11a). No grid of streets
      is drawn: none is attested before the late-Augustan city.
    - North of that the Campus is open turf from the Via Flaminia to the river: "a meadow
      for horses and the most suitable drill-field for the youth", where a crop was
      once thrown into the river as accursed (Dionysius 5.13.2–3), so no fields. That
      it had no trees before Augustus' parks is our inference. Strabo's evergreen turf (5.3.8)
      is Augustan. The plain was wet, "essenzialmente paludosa" (Facchin, p. 8), and
      grazed, so the turf is greener in hollows and scuffed on rises; which spot is which
      is generated. In its middle the She-goat's Marsh, sedge, reeds, mud and shallow pools
      with no hard edge, round the widest bounds given for the basin
      Agrippa made of it (Digital Augustan Rome, Stagnum Agrippae); no source says what grew there.
    - **Agrippa's lake** (`basin.ts`) takes the marsh's place: dug from 25 BCE, full from 19,
      when the Aqua Virgo thought to have fed it first ran (Frontinus 1.10). Both years are
      inferred. It is laid on the pieces of its banks that were found, about 91 by 227 m
      (Kontokosta 2019, fig. 10), and not to Digital Augustan Rome's 240 by 190 m, whose east side is
      a bound and not a find. Its low wall and the marble steps on its north are from there
      (Stagnum Agrippae); its depth, its quay and how it was dug are guesses.
      The marsh, its reeds and its outlet go when the digging begins. Its long side runs
      north to south.
    - **The Euripus** (`euripus.ts`) carries its water to the river from 19 BCE, straight and
      between two walls, through the places its channel was found (Kontokosta 2019, n. 81).
      That the channel is Agrippa's, and its years, are disputed or inferred.
    - **Streams built over** (`drains`, designs.ts) end at the building's edge from the year it
      is begun, as if led into a drain: the Petronia at Agrippa's baths and then at the
      Diribitorium. The Aqua Sallustiana goes underground with the marsh it fed, and its dry bed, like the marsh's outlet, is filled in (`dry`, model.ts).
    - **Agrippa's gardens** (`horti.ts`) fill the ground between his baths, the Pantheon, the
      Saepta and the lake from 19 BCE. That he had gardens near the baths is attested (Dio
      54.29.4; Platner & Ashby); their bounds and plan are not known. The square plots, the two
      paved walks, the pool, the statues and the planting are guesses, and so is the portico
      down the lake's east side, after Scaroina's (Kontokosta 2019, p. 57). Travertine is laid
      before the Pantheon's porch, a guess too, with no colonnades round it: those are of the
      3rd century.
    - **Ground that changes** within the map's years, as here, is a patch of new heights over
      the one baked ground, for its own years (`dug.ts`, in the pipeline and the engine). The
      terrain, what stands on it and what is picked on it read the one set of heights, so
      they change together; the terrain's triangles are chosen to suit the ground of every
      year. What stands beside a change keeps its own level.
    - **How wet it lies** is baked for each spot (plate-2, `wetness` in the pipeline's
      `campus.ts`) and read by the turf and the grass alike, so the damp ground is greener
      and its grass thicker and taller. **Old channels**, shallow dips with water standing
      in them, cross it: two where Facchin has the Tiber's floods run (p. 8 n. 1, from
      Marconi 2006), by the Via del Corso and the Via del Campo Marzio, and a third for the
      plain's "numerosi piccoli corsi d'acqua" (p. 8), its place a guess. So are the depth
      and the bends of all three.
    - **Grass stands on it close in** (`grass.ts`): tufts on a lattice fixed to the ground
      round the point looked at, short where it is dry and in rushes where it is wet, thinned
      out before the lattice's edge. How high the grass stood is not recorded.
    - **Streams** (`campus.ts`, in the pipeline for their lines and in the engine for their
      look). The Petronia follows the Via del Plebiscito to the Largo Argentina (Platner &
      Ashby; Facchin, p. 9) and is taken from there into the marsh, one of the two ways it
      may have gone. The Aqua Sallustiana, a modern name, comes down the Via del Tritone and
      by Montecitorio to the marsh (Platner & Ashby; Digital Augustan Rome), though
      Richardson has it run west to the Tiber. The marsh's outlet reaches the river "forse"
      by the Ponte Vittorio Emanuele (Facchin, p. 9), its way there a guess. The first two
      fade in at the hills' foot and break under the Via Flaminia.
      Each is cut into the ground, its water about a metre under the land and never running
      uphill (`setLevels`, `cutGround`). The water is the Tiber's shader at a stream's size
      (`riverWater`'s `brook`), between banks of mud, cut earth and long grass on a mesh of
      its own, since the terrain's cells are wider than the stream. It widens into pools
      and into a ford where a path crosses. Its depth, width, reeds and willows are guesses;
      Ovid gives Rome's wet ground "willows and hollow canes" (_Fasti_ 6.405–406).
    - **Paths and walks** are ribbons finer than the plates' texels, in the same files. The
      path from the Porta Fontinalis to the voting ground is attested (Livy 35.10.12), its
      line is not. The others, to the river, Pompey's theatre, the Mausoleum's yard and
      Agrippa's bridge, and those joining the Mausoleum, the obelisk and the Ara Pacis, are
      guesses, each from the year what it leads to is there, and spread wide at its door. The
      line of the one along the river is near the Via di Ripetta's.
    - **The ridden ring** (`RIDDEN`) is worn into the open turf south of the Mausoleum, for the
      chariot-races and horsemanship Strabo has on the plain (5.3.8). That there was such a track, its place
      and its size are guesses. Nobody is shown using it.
    - **The Mausoleum's grove** stands behind it from 28 BCE (Suetonius, _Aug._ 100.4;
      Strabo 5.3.8), over the open turf of the years before. Its bounds, its straight walks,
      its kinds of tree and that they are young are guesses. South of the tomb the park runs on
      as clumps of trees over the turf (`parkTrees`), thinning towards the obelisk, as far as
      Digital Augustan Rome carries it; none of those trees is attested.
    - **Agrippa's grove** fills the ground between his lake and his canal from 19 BCE, with
      Lysippus' Fallen Lion in it (`lion.ts`; Strabo 13.1.19). How the lion lay is not
      recorded. It was planted, so its trees stand in rows, crossed by straight walks
      (`IN_ROWS`, fields.ts), all guesses. His park across the Via Lata is a recorded garden, planted from 7 BCE.
    - No tufts stand on ground a building's own model lays round it, its paving or its
      terrace (`covers` in designs.ts), in any year.
    - The Villa Publica and the voting enclosure are points, their
      plans unknown.
  - **The ground between the houses** (`shading.ts`): trodden earth, varying only a
    little so it stays quieter than the houses, with thin grass where nobody walks.
    The generated lanes are worn along it, pale and packed, with darker dirt along the walls and browner yards behind, so that they can be followed between the houses (`lanes.ts`, from the
    lines in model.json), in the years houses stand beside them and never over a
    known building's ground while it stands. A
    house's garden (`Builder.beds`) is beds edged by a low hedge between paths, set
    with shrubs as the garden of the house of the Vettii was (Mau 1902). How either
    lies is illustrative.
  - **Trees are copies of one shape** (`trees.ts`), a crown on a trunk that each
    tree's own numbers make a pine, holm oak, olive, fruit tree or cypress and give
    its own size, tint and uneven boughs.
    - **Habits from the ancient authors**: the pine bare but at its top (Pliny,
      _Natural History_ 16.17; Pliny the Younger, _Letters_ 6.16), the cypress
      mostly tapering and sometimes spreading (16.60), the olive of one stem and
      many branches (16.53). Sizes are illustrative.
    - **Three levels of detail**, picked for each 150 m tile by its scale on the
      screen: leaves on limbs, a lumpy crown on a trunk, and from afar 20 faces.
  - No umbrella pines outside the gardens: the pine skyline that says "Rome"
    today is mostly later planting.
- **The timeline** moves the known buildings. One not yet built, or gone, is not
  shown. One burnt is a roofless shell cut at seven-tenths, blackened towards its
  top (squashing it in height would make its columns stubby).
- **Building sites** (`rome/works.ts`). A temple being built rises through its
  works, from the year they began to its dedication, a course of two Roman feet
  at a time, each part in its own share of the years:
  - The records say when works began and ended, almost never how far they had
    got in a given year. So the share each part takes is a convention, the same
    for every temple, drawn from how Roman builders worked, not a record of any
    one:
    | share     | what goes up                                                                                                  | why                                                                                 |
    | --------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
    | 0–0.08    | the site dug, travertine footings under its walls and column lines                                            | the Augustan podium of Castor (Platner & Ashby, Aedes Castoris)                     |
    | 0.08–0.28 | the podium's core, concrete in lifts inside tufa, a bed at each course                                        | the same; the core and its walls rise together, the walls its formwork              |
    | 0.28–0.55 | the cella's walls in peperino, stepped back as they rise, and the columns, drum by drum, some ahead of others | Mars Ultor's peperino cella lined with marble (P&A, Forum Augustum); Vitruvius 10.2 |
    | 0.55–0.68 | the entablature, an open ring of blocks until the roof closes it                                              | capitals finished in the yard, then lifted                                          |
    | 0.68–0.78 | the roof: its timbers, then its tiles from the eaves up                                                       | Vitruvius 4.2.1                                                                     |
    | 0.78–0.90 | the pediment's figures; the palm on the crane                                                                 | set while the scaffold stands (Pliny NH 36.13); the Haterii relief                  |
    | 0.90–1    | the podium faced in marble, the steps laid, the scaffold and crane gone                                       | the surfaces most easily spoilt go on last                                          |
  - Round it, for the years each is needed: a free-standing scaffold of poles
    round the cella's flanks and back (a marble face takes no putlog holes; J.-P.
    Adam, _Roman Building_, 1994, pp. 145–156); a crane of two legs worked by a
    treadwheel (Vitruvius 10.2.1–3; the Haterii relief), standing outside the
    eaves; and the yard before its front, trodden earth with tufa seasoning in
    stacks (Vitruvius 2.7.5), drums, a roughed capital, a pit of slaking lime,
    heaps of sand and pozzolana, roof timbers and tiles. Left out, as not
    attested: wheelbarrows, decked planking, turning jibs, cranes worked by
    cranks.
  - **Every type works in the same seven stages** (ground, base, walls, upper,
    roof, finish, facing; `Stages`), each type with its own shares of them:
    round temples, basilicas (`BASILICA_WORKS`, the clerestory left open for
    light, Vitruvius 5.1.6–7), senate houses (`CURIA_WORKS`), theatres
    (`THEATRE_WORKS`, the seating and outer arcade rising together as one
    structure of radial walls and vaults, on deep foundations, Vitruvius 5.3.3),
    porticoes and forums (`PORTICUS_WORKS`, the court as the yard), and every
    other type (`GENERAL_WORKS`, rising a course at a time). A bridge has
    no scaffold.
  - **The Mausoleum of Augustus** has a model of its own, a state for each year from 31 to
    23 BCE and then the finished tomb. Its rings and outer wall (`mausoleum.ts`) are on von
    Hesberg's plan. Their method is Cordingley and
    Richmond's, read off its concrete (_PBSR_ 10, 1927, pp. 28, 34): the travertine
    laid course by course and the concrete behind it, inner walls cast between short
    planks tied over the top, earth rammed into the hollows as each lift hardened, all
    of it rising together with no scaffold. What is over the outer wall (`tumulus.ts`) is
    his restoration, measured off his elevation: terraces of earth stepped by two low
    walls, a drum with a Doric entablature and shields, a second mound, and Augustus in
    bronze on the top. Strabo gives the mound, its evergreens and the statue (5.3.8), and
    blocks of the entablature were found; the rest is reconstruction. The evergreens are
    low bushes, since cypresses would hide the drum. The two obelisks and the bronze
    tablets by its door are left out as later. What stood in each year, that it was finished
    in 22, the cranes' places, the ramp and the yard are guesses, and its record says so.
  - **The Ara Pacis** (`arapacis.ts`) goes up from 13 to 10 BCE and stands from its
    dedication in 9. Its size, its two doors, its nine steps and what was carved where are
    known; its reliefs are shapes in their places, not copies. It stands on a terrace level
    with the Via Flaminia, whose outline is a guess, as are the heights of its bands, its
    doors' width and the order of its works. It is drawn in bare marble: it was painted, but
    no source read here says how.
  - **Augustus' obelisk** (`obelisk.ts`) is raised in 11 BCE among derricks, as Ammianus
    describes another's raising in 357 CE (17.4.15), and stands from 10. North of it runs a
    strip of paving with a bronze line for its shadow at noon (Pliny, _NH_ 36.72), its bars
    where the shadow of a point 29.6 m up falls through the year. It is not the dial over a
    whole plaza once proposed, for which nothing has been found. The strip's width is that of
    the piece relaid under Domitian. The base, the shaft's thickness and the works are
    guesses.
  - **The Tabularium goes up on its own plan** (`tabularium.ts`), a state for each year
    from 78 to 66 BCE, because what is known best of it is what the finished building
    hides: the shafts, rooms and sealed chambers in its concrete (Delbrück,
    _Hellenistische Bauten in Latium_ I, 1907, fig. 23). Its method is read off his
    marks (pp. 26–30): courses of 0.60 m, the concrete with the stone or behind boards,
    vaults over boarded centring. How far each year had got, the cranes, the scaffold and
    the yards are guesses, as is everything over the gallery, and its record says so.
  - **The Theatre of Marcellus lies as foundations for twenty years, then goes up** (`marcellus.ts`,
    `theatres.ts`): Caesar "laid the foundations, but did not finish it" in 44 BCE (Dio
    43.49.2), and no more is heard of it until 23. So it is at work in 44, and from 43 left
    lying, the grass further over it in each of three stages. The rings of concrete and the oak
    piles are on the section in Passos 2021 (fig. 11, p. 203). Its pit is dug into the terrain by
    the pipeline (a design's `pit`), shallower than the real one's 7.5 m, so only the top 2 m of
    the concrete show. It rises from 22 to 14, a state for each year, its seats usable by the
    games of 17 (P&A p. 513). From 18 the ground round it is raised to the temples' feet, a dated
    patch like Agrippa's lake (a design's `fill`, `dug.ts`), and paved in travertine whose slabs
    follow the theatre's curve (Vitti 2010, §§ 13, 23; `curvedPaving`, paving.ts). Only some
    2 m were left between it and the portico and temples (§ 11), so it is drawn as tight as it was.
    The Theatre of Balbus is built by the same code on a smaller plan, from 18 to 14; nothing is
    known of its outside. How far each had got in any year is a guess, and the records say so.
  - **Octavia's portico replaces Metellus's** (`octaviae.ts`) from 27 to 24 BCE, round the same
    two temples. Its front, entrance and side walls are known from their remains (Ciancio
    Rossetto 2022); the rooms' sizes, most of the columns, the roofs and the years are guesses.
    The portico behind Balbus's stage (`crypta.ts`) goes up with his theatre: its north wall is
    known course by course (Facchin 2011, n. 95), the rest from the Marble Plan.
  - **Sosius's temple of Apollo goes up in ten years** (`sosianus.ts`), a state for each
    year from 34 to 25 BCE, so what the finished temple hides can be seen: the old temple's
    core shut inside the new podium (Soprintendenza Speciale di Roma, project 34), a pier
    of squared stone under each column with concrete between (Zink 2012, n. 1, after
    Colini), and tufa walls and travertine half-columns under the plaster that made them
    match the marble porch (Grawehr 2022, p. 168, who ends the works about 25). How far each
    year had got, the cranes, the scaffold and the yards are guesses, and its record says so.
  - **Pompey's theatre, portico and senate house go up together** (`pompey.ts`), a state
    for each year from 59 to 56 BCE; from their dedication in 55 the finished models stand
    (a design's `ownWorks` names the builder of its works). They show what the finished
    theatre hides: that its seats stand on concrete vaults over walls of tufa and
    travertine rather than on a hill (Middleton 1892, vol. 2, p. 65), on a foundation of
    travertine slabs at the outer edge (Packer, Burge and Gagliardo 2007), its front of
    travertine half-columns on tufa until it is plastered (Grawehr 2022, p. 167). The
    portico's court is the yard. How far each year had got, that the work went round from
    the north, the boards, the cranes, the scaffold and the yard are guesses, and the
    records say so.
  - **Catulus's temple of Jupiter goes up over the ruin of the old one** (`capitolinus.ts`),
    a state for each year from 81 to 70 BCE. They show what the finished temple hides: the
    old platform's honeycomb of tufa walls packed with clay (Musei Capitolini, _Il Muro
    Romano_), the two patches of concrete in it that are of Sulla's time (Kaderka and Tucci
    2021, p. 175), the three rooms, the pairs of timbers over columns too far apart for
    stone (Vitruvius 3.3.5, 4.7.4), and the bronze tiles before Catulus gilded them (Pliny,
    NH 33.57). It is still open to the sky about 73, since the Syrian princes found it
    "nondum perfectum" (Cicero, _Verr._ 2.4.64). The order of the work, how far each year
    had got, the relaid courses, the roof's frame, the cranes, the scaffolds and the yard
    are guesses, and its record says so.
  - **Paullus's basilica goes up in two halves** (`aemilia.ts`), a state for each year from
    55 to 35 BCE. Cicero saw it "paene" roofed "isdem antiquis columnis" in the summer of 54
    (_Att._ 4.16.8), yet it was dedicated only in 34. So the hall rises first, on its old
    columns, behind the old shops still trading; then the shops and the front with Caesar's
    1,500 talents of about 50 (Appian, _BC_ 2.26); and the site lies idle from Paullus's
    proscription in 43 (_BC_ 4.12) until his son takes it up. Only the four dates are known:
    the order, the pause's length and how far each other year had got are guesses, and its
    record says so.
  - **Caesar's basilica rises where the old one is pulled down** (`iulia.ts`), a state for
    each year from 54 to 47 BCE, the Old Shops trading on while the hall behind them is gutted. Its footings are
    drawn as its excavators found one: a strip of concrete 1.85 m wide, its stones set by hand,
    beside a drain of tufa slabs, over the foundations of the Basilica Sempronia (Galli and
    Ismaelli 2022, pp. 260–262). Of what stood on them they have "non ci sono elementi utili ad
    una concreta proposta" (p. 268), so the piers, arches and roof lead to the finished
    model, which is the later building's. The order, each year's state and the yard are
    guesses, and its record says so.
  - **Saturn, the deified Julius and the Curia Julia go up round the Forum in the same
    years** (`saturni.ts`, `divus.ts`, `curiaiulia.ts`). Plancus's temple of Saturn rises round
    what is left of the old one's platform, walls of travertine filled with concrete over
    vaults, and stands idle from 39 to 33, as its builder was with Antony (Digitales Forum
    Romanum). The deified Julius's is on Richter's plan of the ruin (_JdI_ 4, 1889,
    pp. 138–147), a hollow core of concrete between walls of travertine, the temple narrower than
    its platform; the beaks of Actium are hung on it last (Dio 51.19.2). The Curia is
    trenches when Caesar dies, idle in 43, and taken up in 42 (Dio 47.19.1). The two temples
    share the pieces a temple of squared stone goes up in (`raising.ts`). Each year's state and
    the yards are guesses, and the records say so.
  - **Caesar's forum begins as a street of houses on a slope** (`iulium.ts`, `forum.ts`), a
    state for each year from 54 BCE. The hill is dug away but for the piece kept as the core
    of the temple's podium (Zampieri 2017, p. 275); walls, floors, storeys and roofs follow.
    The square is dedicated in 46 with its shops not done, and from 42 Octavian's wider front
    replaces Caesar's (p. 138). The order, each year's state and the yard are guesses, and
    the records say so.
  - **The fires of 14 and 12 BCE clear the two sides of the Forum** (`basilicae.ts`,
    `aemilia.ts`, `iulia.ts`). Paullus's basilica burns in 14 (Dio 54.24.2) and is drawn a ruin
    of burnt walls; it goes up again from 13 to 3, a state for each year, its shops fronted by the
    portico of Gaius and Lucius. Caesar's burns about 12 and goes up from 10 BCE to 11 CE, its
    piers first and its marble last. The years within each span are guesses, and the records say so.
  - **Castor, Concord, Mars the Avenger and Jupiter the Thunderer share one builder of marble
    temples** (`marmor.ts`): the old temple taken down, footings, podium, cella, columns drum by
    drum, entablature, roof, then the facing. Concord stands crosswise, wider than it is deep.
  - **The Forum of Augustus goes up inside its firewall** (`augustum.ts`), over twenty years from
    25 to 6 BCE and open for business before its temple (Suetonius, _Aug._ 29), which is
    dedicated in 2. The kinked back wall and the four half-round halls are from its published
    plans; the halls' upper order and their roofs, one slope down to the gutter in front, from
    Dal Monte's section after Bauer. Its stages hold for a year or two each and are guesses.
  - **The Parthian arch** (`arcus.ts`) goes up south of the deified Julius in 19 and 18 BCE, three bays
    with the middle one higher, after Vinicius's coin and the pieces found (Gorski and Packer
    2015, pp. 305–307).
  - **Diana and Minerva on the Aventine are drawn from the Marble Plan** (`cornificia.ts`,
    `marmor.ts`). Diana's eight columns across, in two rings, stand in a colonnade two rows deep.
    The plan was carved some 220 years later and no source dates either rebuilding, so both
    temples are plain shapes until their guessed years, 26 and 16 BCE.
  - **The Great Mother's temple burns in 3 CE and goes up again on its podium** (`marmor.ts`).
    Ceres's stays the ruin of 31 BCE until 8 CE, a guess, and is still being built when the map
    ends: Tiberius dedicated it in 17 (Tacitus, _Ann._ 2.49).
  - **Agrippa's warehouses** (`horreum.ts`) go up from their tufa shops to an arcade of
    travertine and a second storey, on the walls as they are mapped today. The heights, the upper
    storey and the years, 25 to 22 BCE, are guesses.
  - **The pyramid of Cestius** (`pyramid.ts`) takes two of the map's years for its 330 days:
    concrete and brick first, the marble close behind.
  - **The Circus's obelisk** goes up as its twin does (`obelisk.ts`), on the arena's floor, and
    the turning posts stand evenly either side of it.
  - **Monte Testaccio** (`testaccio.ts`) grows by a terrace or a few metres every five years from
    about 20 BCE. Nothing so old has been dug there, so its start and every size are guesses.
  - **The Porticus Liviae** (`livia.ts`) is drawn from the Marble Plan, a state for each year from
    15 to 8 BCE: Vedius Pollio's house pulled down, the outer wall and its niches, two rows of
    columns, the roof, then Livia's shrine of Concord and the one vine Pliny saw over the walks.
    The years' states, the shrine's form and the planting are guesses.
  - **Quirinus** goes up again by 16 BCE in Diana's plan (`cornificia.ts`), whose two rings of columns
    make Dio's seventy-six.
  - **Three arches of Augustus's time** (`porta.ts`) stand at old openings. Two take the place of
    gatehouses in the Servian wall, which has its gates and breaches dated for it (`servian.ts`); the
    third replaces one bay of the Marcia's arches over the Via Tiburtina (`Aqueduct.replaced`).
  - **Maecenas's sunken hall** (`wings.ts`) goes through a gap cut in the old wall, whose ends are left
    stepped. The timber roof is a choice between two published views.
  - **Three tombs**: the baker's, in the fork of its two roads (`pistor.ts`), and two round ones
    (`rotunda.ts`), of which the Casa Tonda's height and facing are taken from the other.
  - **The villa under the Farnesina** (`wings.ts`) stands on the bank as Lanciani drew it, its lost half
    a mirror of the half that was dug.
  - **The Naumachia** is a basin like Agrippa's lake (`basin.ts`), of the size Augustus gives. Its ships
    are out in 2 BCE only. Its site is disputed, and the record says so. It lies where Digital
    Augustan Rome maps it, between the Via Aurelia and the Via Campana; its banks climb or fall at one
    gentle slope until they meet the old ground (`bank`, `dug.ts`), no house, farm or tomb is laid on
    them, and its grove thins out into the fields (`BASIN_GROVE`, the pipeline's `model.ts`).
  - **Apollo's temple on the Palatine rises over Octavian's buried house** (`palatinus.ts`), a
    state for each year from 35 BCE. The house is cut down and filled in behind retaining
    walls; the podium's walls of cut stone go up and concrete is cast between them, over
    three vaulted tunnels (Zink 2012, pp. 389–397); then marble walls and columns, and the
    yellow portico beside them. The order, each year's state, the house's rooms and the yard
    are guesses, and the record says so.
  - **Octavian's own house is built, lived in and begun again** (`octavian.ts`). Its first
    court goes up from 42 to 40 BCE. In 36 he starts a second to the east, and lightning
    stops it: "la plupart des pièces … ne furent pas achevées" (Gros 2009, § 6), some still
    full of the hill's own earth (Pensabene). So 36 shows the house standing beside a wing
    of half-built rooms, the old court's columns being changed for travertine. The years,
    how far the wing had got and the yards are guesses, and the record says so.
  - **The senate house burns, and is rebuilt** (`hostilia.ts`). For 52 BCE a design may have
    a ruin of its own (`OWN_RUINS`) in place of the cut-down shell: walls broken and blackened,
    the roof's charred timbers inside. Faustus Sulla then builds on what is sound, idle in 48 while
    he is with the Pompeians, finished by 46, when Cicero speaks of its walls (_Marc._ 10).
    How much stood, what was kept and each year's state are guesses, and the record says so.
  - **The temple of Ceres lies in ruins** (`ceres.ts`), from the fire of 31 BCE to the end of the
    map: its three rooms open to the sky, their walls broken along their courses, its Tuscan columns
    whole, snapped or fallen, and the wooden roof, its tiles and a clay figure from its gable where
    they came down. No source describes the ruin, so all of its state is a guess, and the record
    says so.
  - **Pompey's senate house is left a burnt shell** (`pompeiana.ts`), from Caesar's funeral in 44
    BCE to the end of the map: its concrete walls broken under their stone skin, the roof's timbers
    and tiles on the floor, its doorway walled up from 42 (Suetonius, _Iul._ 88). Pompey's statue
    stands in it until about 20, when it goes onto a marble arch before the theatre's stage:
    Augustus moved it there (_Aug._ 31), in a year nobody gives. How much stood, and the
    statue's place and look, are guesses, and the record says so.
  - **The Saepta rises from its south end** (`saepta.ts`), a state for each year from 43 to
    40 BCE, on footings dug round the old voting lanes. Its long walks go up side by side
    (`walk.ts`), without the marble that Agrippa added (Dio 53.23.2). Its south wall is left
    open for a gateway and two small doors: the later building opened on that side, in a way
    not known (Digital Augustan Rome). No source dates any step, so the years are guesses
    too, and the record says so. From 26 its walks have Agrippa's marble and pictures, the
    west one the Argonauts (Dio 53.23.2, 53.27.1): that there were such pictures is known,
    and how they looked is not.
  - **Agrippa's quarter goes up beside it.** The Pantheon (`pantheon.ts`) in 28–26 BCE: a porch
    on a foundation found under Hadrian's, and behind it a round court open to the sky, one of
    several restorations. The baths (`thermae.ts`), a round sweating room and an exercise court
    from 25, with the rest raised round them in 22–20 as the aqueduct came; their plan is a
    guess. The Diribitorium (`diribitorium.ts`), slowly from about 20 and unroofed at Agrippa's
    death in 12 (Dio 55.8.4), then under its larch beams 100 Roman feet long. Only the years
    they were finished are recorded, and the records say so.
  - **Agrippa's bridge** has four piers and the openings between them from what lay on the
    river's bed (Borsari 1887; Hoggarth 2019, p. 39). Nothing of it was found above the
    water: its stone arches, width and height are guesses, and so are its years, which are
    those of the aqueduct it may have carried.
  - **The Porticus Vipsania** (`vipsania.ts`) goes up from 10 to 5 BCE, half built in 7 when Dio
    has it "not yet finished" (55.8.4). Its remains are not identified, so its place in the
    park, its plan and its six states are guesses. Agrippa's map of the world is painted on its
    inner wall, a sketch in the cloak-shaped outline Strabo gives the inhabited world (2.5.6),
    not a copy: nothing of the map survives. The finished roof hides it at every tilt the
    camera has, so in 5 the roof is still open over it, for the painters' light.
  - **Portunus's temple goes up on an older one** (`portuni.ts`), a state for each year from
    80 to 76 BCE: the old platform cut down, travertine slabs clamped round tufa and rammed
    earth, tufa walls between travertine columns, white stucco last (Adam 1994, pp. 6, 45–49,
    102; Fiechter 1906, p. 245). It is dated only to within a few decades, so the years, the order
    and the yard are guesses, and the record says so.
  - **Four bridges are building sites** (`bridgeworks.ts`), each drawn at one moment of
    each year: the Fabrician in 62 BCE with one arch closed and the other half laid; the
    Cestian in 46, a guessed year, with its piers being founded; the old bridge of piles in
    60, 32 and 23, broken by storm or flood (Dio 37.58.3, 50.8.3, 53.33.5) and going up again;
    and Agrippa's from 22 to 20, pier by pier from the city's bank. The Fabrician has a scaffold
    in 21, when the consuls repaired it. The dams of stakes
    and clay, and the screw and wheel that empty them, are Vitruvius's (5.12.5–6). The
    stones that carried the Fabrician bridge's timber frames still stand out from its pier
    (Camardo and Rossetto). The frames themselves, how far each had got, the boats, rafts,
    cranes and yards are guesses, and the records say so.
  - **Timber centering** stands under a third of a storey's arches at a time,
    moved along as the work goes (J.-P. Adam, _Roman Building_, pp. 357–358). No
    Roman picture of it survives, so its sizes are a guess.
  - **Rebuilding.** A record's works span may say what of the old building they
    `kept`: `footings`, its `podium`, or its `walls`, each only where a source
    says so; left out, the works start from bare ground. The first year is spent
    clearing the ruin. Each burnt or building span of a record is its own, so a
    temple burnt one year and rebuilt from the next stands as a shell and then
    rises (the Capitol's, burnt in 83 BCE and rebuilt on the old foundations,
    Dionysius of Halicarnassus 4.61.4).
  - **Being finished**: work a source puts on a building after its dedication. A
    temple stands whole, the scaffold still round its cella (round the Capitol's, along one
    flank at a time); the span runs to the
    last year a source puts work on it (the Capitol's to 62 BCE: Suetonius,
    _Divus Iulius_ 15). The inspector's Fabric lane hatches it more sparsely than
    building.
  - Works still going on when the map ends get as far as their design says
    (`progress`).
  - Works are dated only where the sources date them (the Pons Fabricius in 62
    BCE, CIL VI 1305; Venus Genetrix from its vow at Pharsalus in 48 to its
    dedication in 46; Pompey's theatre by 57, the Chronicon Paschale's year for its
    foundations, to 55). Where no
    source dates them, the building appears in its first year.

**The ground** (`plate.ts`, `rome/shading.ts`) is the map's own terrain, with only
what the city adds drawn on it:

- The terrain is laid on the Mapterhorn heights smoothed over ~45 m
  (`ground.png`; ~14 m over the Capitol, so its brows and summits keep their
  height), so the surface model's modern buildings do not show, and the model
  stands on it exactly. It is lit with its slope drawn up twice, so the hills
  read.
- **The ancient valley floors** (`ground.ts`). Since antiquity the valleys have
  filled up. Where SITAR records the height of ground walked on then
  (`rome-levels.geojson`), the valley floor is set to it, each correction citing
  the excavated pieces whose levels give its height: the Forum valley and the
  Argiletum's mouth (13.5–13.9 m), the valley of the Colosseum, the Via Appia at
  the Porta Capena and the Via Flaminia at the foot of the Capitol. The model's
  ground there is 22–29 m, so the floors fall 9–15 m. A correction follows its
  valley, over ground no more than 12 m above the floor and up to 450 m out,
  lowering the floor fully and the valley's sides less. Where no valley floor
  was excavated the terrain is as it is; hillsides and the Velia are left out,
  where the terrain model is too uncertain to measure against.
- Inside the walls, the ground between the houses is trodden earth: the
  terrain's colour pulled most of the way to it, its relief kept.
- Close in, the terrain takes the model's shadows itself, on its own mesh.
  Further from the city it carries them baked: each footprint swept away from the
  sun. Only what stands through the whole window casts a baked shadow.
- The Tiber is drawn from OpenStreetMap's outline of its water, across the whole
  plate's grid: in the map's river colour, and close in in its own. The map's line of it is OpenStreetMap's
  centreline (`tiber` in features.yaml, drawn in place of HydroRIVERS'), so the
  water hands over to the line by zoom without a break.
- The city's streets show only while they can be drawn at their width; the map's
  roads give way to them then. The roads out of the gates run on as far as the
  country round the city (`countryMask`), and past the Aurelian gates they are
  the same Itiner-e line as the map's, so one fades into the other where the
  fields fade into the map's ground.

**Streets and roads** (`streets.ts`) are paved in basalt: the censors of 174 BCE
had the city's streets paved in it (Livy 41.27.5), and the Via Appia was paved
from 293 BCE (Livy 10.47.4). It is a warm grey, not black, so the city stays
light; close in, the joints of its polygonal blocks are drawn, a size that is
illustrative. Pale worn patches and darker stained ones break up the grey from
farther off than the blocks show. Along each edge is a kerb of paler stone, as was
found on the Appia (SITAR 12079) and the Praenestina (SITAR 3582) and is a guess
elsewhere, with earth trodden in over it and a worn verge in the grass. All of this
is drawn in the ground's shader (`shading.ts`), with no geometry of its own. The
lanes are trodden earth. The streets are:

- the Forum and Palatine streets from OpenStreetMap's paths on the excavated
  paving;
- five streets traced along the modern streets Platner & Ashby identify them
  with: the Alta Semita, the Vicus Patricius, the Clivus Suburanus, the Vicus
  Cuprius and the Clivus Argentarius;
- streets drawn from the evidence (`routes.ts`) where no one modern street
  carries them: the Vicus Tuscus, the Vicus Iugarius and the Argiletum beyond
  their surveyed stretches, the Vicus Longus, the Clivus Publicius, the Clivus
  Victoriae below the Great Mother's terrace, and the street up the valley from the
  Porta Capena. Each is a line through the pieces
  of its paving that excavations found (SITAR, cited by number; `sitar.ts`), the
  points the sources fix (gates, street corners, the temples they passed), and
  between them the cheapest path over the ground, off the monuments and the
  river, so a street keeps to its valley and climbs a hill across the slope.
  They are paved as the surveyed streets are; the plate marks them, and the traced
  streets, as less certain (`plate.ts`). Digital Augustan Rome's
  plan of 14 CE is read for which streets there were and roughly where; since it
  carries no licence, none of its drawing is copied;
- the 110 excavated pieces of street that belong to no recorded street, kept in
  `data/geometry/rome-sitar.geojson` for the generated streets to follow;
- **the consular roads out of the gates** (`roads.ts`). Itiner-e runs every road
  inside the later Aurelian Wall straight to the Forum, so its lines cannot be
  the roads the gates opened on. Eleven roads run from their gates, or the Pons
  Aemilius, out past the board's edge, each a line through the gate
  (servian.ts), the sources' fixed points (the later Aurelian gates, the forks,
  the bridges), SITAR's reconstructions of the Flaminia, the Appia and the
  Latina, and the excavated pieces of their paving
  (`data/geometry/rome-roads.geojson`), then Itiner-e's line from where it keeps
  to the ancient road. Left out: roads unattested in the window or with no
  bridge to them (the Ardeatina, the Triumphalis and Cornelia, and others). The
  suburb's houses, the tombs and the plots of the country face these roads.
- **the roads of trodden earth**: those argued from the buildings beside them
  (`roads.ts`), about 10 m wide, and a way out of each gate that no recorded road
  left by, to the nearest road, and along the agger's ditch, whose courses and width
  (about 5 m) are guesses. The plots of the country stop at a verge beside them
  (fields.ts `ways`). They are packed pale down the middle, damp and dusty in
  patches, with gravel close in and a ragged edge; all illustrative.

**The look** is a photograph of a model city on a table (`ModelLayer.ts`,
`miniature.ts`):

- matte materials: the known monuments in their stone, the houses plainer
  stucco and bare rubble under terracotta, the wall tufa, the trees muted green;
- the monuments' walls and podiums in the blocks of their stone (`SKIN.blocks`):
  bare tufa rough, marble closely jointed, and stucco faintly ruled into blocks, as
  some at Pompeii was (Mau 1902). The stone and its years are each building's own
  (`STONE_OF`); the ruling of the stucco, the blocks' sizes and the weathering are
  illustrative;
- a low, warm sun from the north-west, the terrain's light direction, 36° up,
  casting real shadows across roofs and streets, the shadow map fitted to the view
  each frame so its texels stay near a metre, and the shadows' edges softened over
  about half a metre close in;
- a paler, cooler sky, brightest overhead and towards the sun, and a warm bounce
  off the ground, which keep the shaded walls light and in the colour of their stone
  and a column in the shade round. The two are balanced so that level ground comes out
  at its own colour, as bright as the unlit terrain beside it and as the legend's
  stones, and in shadow as dark as the terrain in shadow;
- a light wash of relief over the whole model, as an illustrated map shades its
  hills, so the seven hills read from straight above, where the roofs cover most
  of the ground. It is light because the valley floors at their ancient depth
  give real slopes and shadows; a stronger wash turns roofs on the slopes muddy;
- everything darkening where the model overshadows itself: a grid of the height
  of what stands in each 2 m cell, blurred over about 10 m and 30 m, against
  which a narrow street, a courtyard or the foot of a wall under a taller
  neighbour sees less of the sky, rebuilt when the year changes;
- a little warm haze with distance;
- the generated houses' walls and roofs painted on in the shader, drawn only
  while they are a few pixels across: shops open to the street on the ground
  floor, as the street fronts of Pompeii and Herculaneum (Wallace-Hadrill 1994;
  Ellis 2018), small windows above, a darker dado, and tiled roofs, as Rome's
  were from the war with Pyrrhus (Pliny, _Natural History_ 16.36). Close in, each
  opening is seen into, to the depth of the wall or of the shop; some windows are
  closed by board shutters (Mau 1902); the round cover tiles catch the light; and
  plaster, tiles and earth are weathered unevenly. It costs no geometry. Where the
  doors and windows fall is generated, as the lots are;
- the mesh, the ground and the street detail cut into tiles, each drawn only where it
  is in view or casts its shadow into it, so a close view draws a small part of the
  city;
- tilted, a tilt-shift: the top and bottom of the frame out of focus, as a
  close-range photograph of a model is, run only while the model stands and the
  view is tilted. Close in on the streets it is mostly let go, so they are sharp.

The terrain is drawn 1.5 times its height, so the hills read; **what stands on it is
drawn at its true height** (`Builder.drawn`), so a street is as deep for its width as it
was. Foundations run down as far as the ground beside them does. Only what spans the
ground's own rises and falls is drawn out with them whole: the bridges, the Tiber
Island, the aqueducts, whose channels run level, the walls against a cut slope, and the
tomb of the Scipios in its hill. The city wall stands at its true height over the higher
of the grounds either side of it.

**Zooming in**, the city comes in first and the country round it last, so that
Rome never looks like a patch of different ground in Italy's:

- **From ~70 m/px to 50** the city fades in as a picture of the model drawn from
  straight overhead (`rome/portrait.ts`, ModelLayer `paint`), in its sun and its
  shadows, drawn again for each year's buildings: only the city, its suburb and
  its known gardens, on the map's own ground. Further out Rome is ordinary
  terrain like any other town.
- **From 14 m/px to 8** the model rises out of that picture, which fades out
  under it, so the city only ever stands in 3D once its buildings are a few
  pixels high. The earth, the smoothed lighting and the baked shadows come in
  with it.
- **From 8 m/px to 4**, once it stands, the country comes in (`FIELDS_MPP`),
  evenly over the whole view: the fields, and the olives, orchards and baked
  shadows standing on them, together. Towards the country's edge its plots drop
  out one by one into the map's ground.

**The legend** keys the model while it stands. Its first column is the three ways a
thing is known, each with a line saying what it means. Pointing at one shows it alone:
it keeps its colours and all else turns to plaster, as an architect's model is, the
names of the buildings fading with them. A click keeps it so while the reader moves
about, and closing the legend brings the colours back. The stones are its second
column, a plain key. **A click** on a known building says in the same words how its form
is known; on a generated one, that nobody knows what stood there. Each way has its
picture (§8.3), the same in the legend and the inspector.

**Names** are few: the hills in widely spaced capitals bowed over each hill's
long axis, as the engraved plans set them; the quarters and the Tiber in italic;
a few of the monuments from 1.5 m/px, the rest dotted and named when pointed at (§7.4).
All are light type with a dark halo, which reads over the model's roofs where dark ink
sinks into them. The hills are laid on the ground; the quarters stand level on the screen at a
fixed size, since on the ground they run over the roofs and a low view crushes them.
They come in
turns as the zoom comes in, so that no view carries every layer at once: the hills
alone to about 2.5 m/px, then the quarters as the hills recede, then the
monuments. Streets are not lettered. A click inside a monument's outline opens
it, or inside the footprint drawn for one with no outline.

**Closer zoom**: over the city the camera may come to 700 m (~0.4 m/px) against
4 km elsewhere, easing back over 1.5 km outside it.

---

## 8. Visual direction

**Reference:** Imperator: Rome, as a direction to be inspired by, not a thing to
copy. What we take from it:

- **Three maps in one**, one per zoom tier (§7.6), with smooth transitions.
- **Typography carries the map:**
  - one serif family in caps, generous tracking, set along each territory's
    shape and sized to it;
  - dark ink printed onto the map with no boxes, crossing rivers and borders
    freely;
  - sea names in a second voice: italic, warm gold, on dark water.
- **Water as a deliberate contrast:** deep saturated navy with a bright
  shallows band.
- **Restrained colour:** muted political pastels and a few earthy terrain
  families, tied together by one dark ink.
- **Close-up detail comes from texture, not from data density.**

**What we do not take:**

- Its invented province grid and anachronistic names.
- Fields everywhere. (Round the model of Rome, §7.7, the farmland is drawn close
  in, keyed as generated.)
- 3D models and unit markers. (The model of Rome, §7.7, is the one exception: a
  museum model of the capital, not game pieces.)
- A heavy game interface.
- Its fonts or art, which are licensed to Paradox.

### 8.1 Palette

| Token          | Hex                                            | Use                                                                  |
| -------------- | ---------------------------------------------- | -------------------------------------------------------------------- |
| `sea-deep`     | `#1E3150`                                      | open sea                                                             |
| `sea-shallow`  | `#3E8C98`                                      | shallows band                                                        |
| `parchment`    | `#D8D2C4`                                      | what client kingdoms' colour is washed towards                       |
| `paper`        | `#D9CFB8`                                      | the sheet beyond the known world, browning towards `#CDBE9E` far out |
| `ground-arid`  | `#D6A774`                                      | desert, steppe                                                       |
| `ground-green` | `#7C8848`                                      | fertile lowland                                                      |
| `rock`         | `#8C8378`                                      | high and steep ground                                                |
| `ink`          | `#2A241E`                                      | type, borders, roads                                                 |
| `ink-sea`      | `#B48C48`                                      | sea names                                                            |
| political      | Rome `#AE4A42`; others muted blue or sea-green | assigned per power, stable across years                              |

### 8.2 Type

- **Land names:** Cinzel, an open Trajan-derived capital face,
  tracked +8% to +40% depending on how much room the label has.
- **Water and secondary names:** EB Garamond italic.
- **Settlements:** EB Garamond Medium, mixed case (§7.4). True small caps
  would need OpenType shaping (harfbuzz), and a fake from scaled capitals is
  not used.
- **Language:** Latin nominative by default. The Greek-speaking east keeps
  Greek forms where only Greek is attested. It is not silently latinised; this
  is carried over. A place in the city of Rome is named in English where
  English writers use the English name (Temple of Saturn, Sacred Way), marked
  `preferred` on that name, and in Latin where the Latin is the name (Emporium,
  Rostra, Forum Boarium). Search finds it by either.

### 8.3 Discipline

- A written style spec (this section) comes before shader work.
- **Side-by-side screenshot checks at each zoom tier, against the references.**
  Every change must move towards them rather than add something.
- The interface is minimal and quiet: a timeline, an inspector and a legend.
  No default component-library look.
- **The interface theme is an engraved atlas** (`apps/explorer/src/index.css`).
  The panels are printed matter laid over the map, in the map's own inks:
  - two modes: **parchment** (the sheet: paper, dark ink, Rome's red deepened
    to carry cream type) and **ink & gold** (the sea's voice: warm near-black,
    cream type, the sea names' gold);
  - Cinzel for inscriptions (titles, buttons, small labels), EB Garamond for
    the book; lining figures for years in tables;
  - ornament is hairlines, a double rule round each panel, a faint paper grain
    and one seat diamond: on the selected row of a list and the divider. The
    timeline is an engraved ruler, not a progress bar: nothing is filled, and
    the year is a gold index mark on the line. Confidence badges are dashed
    when uncertain, as the map's lines are.
  - The panels follow the reader's system theme.
  - The map is for desktop only (§2): it has no pinch to zoom. On a phone or
    tablet (a touch screen with no mouse or trackpad attached) the loading
    plate stays, gold on the open sea. It shows the whole ruler with the map's
    first and last years, a rule with the seat diamond, a short note that the
    map is read on a computer, and a gilt button to send the link on. None of
    the map is fetched (`src/lib/handheld.ts`).
  - The way in to Rome is one unbroken zoom: the city from overhead first, laid
    on the ground as a picture (§7.7), and the model rising out of it. What it
    takes to draw them is made ready under the loading plate. On a slow computer
    a reader may get there first: the zoom then slows to a stop just short of the
    city, with a small line of italic at the foot of the map
    (`src/components/Approach.tsx`), and goes on by itself. Nothing covers the map.
  - The timeline is a slim strip in the bottom-right corner, 40 px in both
    states, that never moves: it always shows the year and opens its ruler
    beside it. Only its toggle opens or closes it.
  - The legend is a row of the title block, under the index. Its key opens beside
    the title block, over the map, about half its height: it never moves and never
    covers the person panel. It has short columns, without headings and of three
    rows at most: who holds the ground, how well that is known, the marks, and, in
    a year with events, how surely their points are placed. It lists only what the map shows: a kind of doubt in a year that has
    some, a mark at a zoom that draws it, and a town only where there is room, as
    a named dot explains itself. Pointing at a row of the first two columns also
    shows that ground alone: its colour is held up at zooms where fills fade and
    loses some of its white, so a pale client stands out and a full colour hardly
    changes, and every other claim thins to a trace. It gets no outline: one breaks
    off at every coast, buries a small kingdom, and reads as a stronger border. The
    land itself is left as it is. Repainting it to set off a small part fails
    either way: pale, it reads as the part picked out; dark, it is no longer this
    map. No claim recorded is only a key, as that land has no colour to show. A
    click keeps it so. "Show uncertain claims" is a row only for that, as the map
    has no sign for doubt (§7.3): it has an eye, not a swatch. The legend is not a
    dialog: the map and timeline stay live while it is open, and only its row
    closes it. It starts closed, and the reader's choice is remembered.
  - Events have the top-right corner: a bar that gives the year's count and opens to
    its list, and from there to one event. The list is in order of time under the wars
    its events were fought in, each with its years as a run of segments, and then what
    was part of no war. Under a name stand the day and the place, where they are
    known: a day nobody records is left out, not apologised for. A year of more than a
    dozen events gives each one line, the larger in bold. The right-hand column shows one thing at a time: inspecting
    a place or territory folds the events to their bar above it, and opening an event
    closes the inspector. A year without events offers the nearest years that have them.
  - An event's panel gives the war it was part of, as a link over its name, then its
    date and place, one sentence, the sides facing each other with the winners on the
    left, and what came before and after. A war's lists all of its events by year. How
    we know it is a page of its own behind the panel: the passages, by what each was
    read for. A territory's panel tells how the ground changed hands, down one line
    from holder to event to holder.
  - What opens something is marked by its text, never by a ground behind it: a dotted
    underline and the accent colour on hover. Names within running text, people's
    among them, carry a faint dotted underline at rest.
  - While the list or an event is open, bars stand on the timeline's ruler at the
    years that have events, taller for more; pointing at one gives its count. They grow out of the rule as the events
    open and fold back as they close, and the ticks give way to them; the rest of
    the time the ruler is plain. A bar's height goes by the square root of the count, so
    quiet years still show beside the fullest. They say where there is something to
    read, not how much happened.
  - The title block's last row is About. It opens the one dialog in the
    interface: what the map is, where it stands, how to use it, how far to
    trust it (§1, with Rome's generated fabric as the exception, §7.7) and whose work it is
    drawn from (§6), read on its own rather than beside the map. It is written
    plainly and without a narrator: no "we" or "I". On hover, and
    while the legend is open, a row's icon takes its text's colour.
  - Search is the atlas's index. The top-left corner holds the plate's title
    block, the map's name and the years it covers in the
    double rule, with "Index of names ⌘K" under it. Each result is its map
    mark, its name, a dotted leader and what it belongs to (`Province of
Roma`); what is not on the map in the year shown is greyed with its years,
    and going to it moves the timeline to the first. With nothing typed it
    offers the year's largest polities and its great cities. The map stays
    sharp behind it under a thin paper wash.
  - **Icons** are our own where they stand for something of this atlas, and
    lucide's for plain controls (arrows, close, ticks). Ours are in
    `src/components/icons`, as components and not `.svg` files, which cannot see the
    theme. No colour is written into one: a line takes its text's colour, and a picture
    takes the `--icon-*` colours of `index.css`, which has a set for each mode.
    - _Menu icons_ (`menu.tsx`) are the plain, familiar shape of the thing, on an 18 px
      grid in one line of 1.2, with flat ends and sharp corners (`Icon.tsx`), as the
      rules and the serif type are. A detail is there only if it is the atlas's own: the
      legend's bullets are a town's dot, a seat's diamond and a colour.
    - _The buildings_ that say how a form is known (§7.7) are pictures, built in the
      round from measured solids by `scripts/draw-buildings.mjs`, from one viewpoint and
      in one light, so that they stand as a set. The guessed temple is the known one,
      faint, on a podium as solid; its broken line is the map's for doubt. To change
      one, change the script and run `npm run icons`. They need 40 px or more.
  - Italic is kept to short phrases. An event's panel has
    none: its dates, names and lists are upright. Tooltips and notes are upright: Garamond
    italic thins out over a sentence, and light-on-dark type at 13 px breaks
    up as Garamond Regular does on the map (§7.4).
  - `/playground.html` shows the interface over screenshots of the three
    tiers, a specimen of every component, and a live token editor.
  - shadcn components are ours once themed. Nine carry edits beyond the tokens
    (badge, button, card, command, dialog, dropdown-menu, select, skeleton,
    slider): never re-add them with `shadcn add --overwrite`.

---

## 9. Engine API

```ts
const map = await RomeMap.create(container, { camera })

map.setYear(-48, { animate: true }) // astronomical years (§5.2); 49 BCE
map.flyTo({ kind: 'place', id: 'roma' }) // or a polity; entries() lists them
map.setFocus('parthia') // bring a polity forward; null clears it

const hit = await map.pick(clientX, clientY) // { place } | { territory }: the claim this year
const all = await map.entries() // everything searchable, named for the year shown
map.shows(ref, year) // whether a place or polity is on the map in a year
map.flyToAll(points, { inset, closest }) // frame several points clear of the panels
map.project(x, y, z) // a world point in the window, for what an app draws over the map
map.placeBoxes() // where the town names stand, to keep clear of
map.watchCamera(listen) // called when the view moves; returns how to stop
map.onModel = (shown) => {} // the model of Rome (§7.7) has risen or sunk back
```

The engine is framework-free: it owns a canvas inside the container it is given,
and apps drive it through these methods. A thin React wrapper lives in the
explorer app.

---

## 10. Hosting and budgets

- **Terrain** comes from Mapterhorn's hosted tiles at runtime.
- **Everything else is ours and small:** the atom field, claims, vectors,
  fonts and baked overlays, served as static files with the app. Static hosts
  limit file size and count (Cloudflare Pages: 25 MiB a file, 20k files on the
  free plan), which is why the deep tiles are packed (§7.2).
- Local development needs no hosting at all.
- **Budgets:**
  - 60 fps at 1440p on an M1-class laptop;
  - first frame under 5 MB transferred;
  - scrubbing the year never drops a frame.

---

## 11. Risks and open questions

- **The hosted terrain's terms and rate limits** are unverified. If they fail
  us, the answer is to bake our own Albers terrain tiles for the frame, which
  means taking on hosting.
- **HydroRIVERS' licence** is to verify (data/sources.yaml).
- **Neighbour extents** (Parthia, Germania, Arabia) have weak evidence. The
  default is seats and soft schematic zones, never confident polygons.
- **Curation effort dominates engineering.** The data work is the main job,
  not a side task. What looks wrong or rests on weak ground is listed in
  data/DOUBTS.md.
