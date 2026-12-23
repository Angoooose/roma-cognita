#!/usr/bin/env node
/**
 * Draws the three buildings that say how the model's buildings are known
 * (DESIGN.md §8.3) and writes them to apps/explorer/src/components/icons/buildings.tsx:
 *
 *   npm run icons
 *
 * Each is built in the round, from measured solids, and seen from one viewpoint, so that
 * every edge falls where it would. x runs across the front, y back from it, z up. A
 * colour is only ever a name here; index.css gives it its value in each theme.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as prettier from 'prettier'

const OUT = fileURLToPath(
  new URL('../apps/explorer/src/components/icons/buildings.tsx', import.meta.url),
)

/** The drawing's box, and the clear margin inside it. */
const WIDTH = 48
const HEIGHT = 40
const MARGIN = 1

/** Line weights: a solid's outline, the lines within it, and the broken line of a guess. */
const OUTLINE = 0.34
const INNER = 0.2
const BROKEN = 0.42
const DASH = 1.5
const GAP = 1

const v = (name) => `var(--icon-${name})`
const MARBLE = {
  lit: v('marble'),
  top: v('marble-top'),
  side: v('marble-shade'),
  line: v('line'),
}
/** The same stone, only imagined. */
const GHOST = {
  lit: v('ghost'),
  top: v('ghost'),
  side: v('ghost-shade'),
  line: v('ghost-line'),
}

// --- the view ------------------------------------------------------------------------

const TURN = (28 * Math.PI) / 180
const TILT = (17 * Math.PI) / 180

/** A point of the building on the page, seen from the front, to the right and above. */
const project = ([x, y, z]) => [
  x * Math.cos(TURN) + y * Math.sin(TURN),
  -(z * Math.cos(TILT) + (y * Math.cos(TURN) - x * Math.sin(TURN)) * Math.sin(TILT)),
]

/** A list of shapes, drawn in order: the later over the earlier. */
function drawing() {
  const shapes = []
  return {
    shapes,
    /** A face: filled, and outlined if it has a line. */
    face: (points, fill, line, width) =>
      shapes.push({ points: points.map(project), fill, line, width }),
    /** A line, open at its ends. */
    line: (points, line, width, broken = false) =>
      shapes.push({ points: points.map(project), line, width, open: true, broken }),
    /** A shape already on the page. */
    flat: (shape) => shapes.push(shape),
  }
}

const round = (n) => +n.toFixed(2)

/** Twice a polygon's area, signed by the way it winds. */
const winding = (points) =>
  points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length]
    return sum + x * ny - nx * y
  }, 0)

/** The shapes as JSX paths, scaled to fill the box and stood on its foot. */
function paths(shapes) {
  const xs = shapes.flatMap((s) => s.points.map((p) => p[0]))
  const ys = shapes.flatMap((s) => s.points.map((p) => p[1]))
  const [left, right] = [Math.min(...xs), Math.max(...xs)]
  const [top, foot] = [Math.min(...ys), Math.max(...ys)]
  const scale = Math.min(
    (WIDTH - 2 * MARGIN) / (right - left),
    (HEIGHT - 2 * MARGIN) / (foot - top),
  )
  const dx = (WIDTH - scale * (right - left)) / 2 - scale * left
  const dy = HEIGHT - MARGIN - scale * foot

  const out = []
  for (const s of shapes) {
    let points = s.points.map(([x, y]) => [x * scale + dx, y * scale + dy])
    // All wound one way, so that two joined in a path never cut a hole in each other.
    if (!s.open && winding(points) < 0) points = points.reverse()
    const d =
      points.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)} ${round(y)}`).join('') +
      (s.open ? '' : 'Z')
    const style = [
      s.fill ? `fill="${s.fill}"` : '',
      s.line ? `stroke="${s.line}" strokeWidth="${s.width}"` : '',
      s.broken ? broken(points) : '',
    ]
      .filter(Boolean)
      .join(' ')
    const last = out.at(-1)
    // Neighbours in one style are one path; an outlined face must stay over the last.
    if (last?.style === style && !(s.fill && s.line) && !s.broken) last.d += d
    else out.push({ d, style })
  }
  return out.map((p) => `<path d="${p.d}" ${p.style} />`).join('\n')
}

/** Dashes stretched to fit, so that a broken line starts and ends on one. */
function broken(points) {
  const length = points
    .slice(1)
    .reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0)
  const n = Math.max(1, Math.round((length - DASH) / (DASH + GAP)))
  return `pathLength="${round(n * (DASH + GAP) + DASH)}" strokeDasharray="${DASH} ${GAP}" strokeLinejoin="miter"`
}

// --- the temple ----------------------------------------------------------------------

/** The podium's breadth, depth and height; its steps' reach, and their side walls'. */
const BREADTH = 10
const DEPTH = 17
const PODIUM = 2.4
const REACH = 2.8
const CHEEK = 1.6
const STEPS = 3
/** Heights: the columns' top, the beam's, and the ridge. */
const CAPITAL = 10.3
const EAVE = 11.7
const RIDGE = 14.5
/** How far the roof oversails the walls. */
const OVERSAIL = 0.45
const ROOF_FRONT = -OVERSAIL
const ROOF_BACK = DEPTH + OVERSAIL
/** The front columns, the middle bay the widest, and the row they stand in. */
const COLUMNS = [0.85, 3.55, 6.45, 9.15]
const ROW = 0.85
/** The front wall of the hall, behind the porch. */
const HALL = 7.1

const GABLE = [
  [-OVERSAIL, EAVE],
  [BREADTH + OVERSAIL, EAVE],
  [BREADTH / 2, RIDGE],
]
const ROOF = [
  [BREADTH + OVERSAIL, ROOF_FRONT, EAVE],
  [BREADTH / 2, ROOF_FRONT, RIDGE],
  [BREADTH / 2, ROOF_BACK, RIDGE],
  [BREADTH + OVERSAIL, ROOF_BACK, EAVE],
]

/** An upright facing front, and one facing right. */
const front = (x0, x1, y, z0, z1) => [
  [x0, y, z0],
  [x1, y, z0],
  [x1, y, z1],
  [x0, y, z1],
]
const flank = (x, y0, y1, z0, z1) => [
  [x, y0, z0],
  [x, y1, z0],
  [x, y1, z1],
  [x, y0, z1],
]
const level = (x0, x1, y0, y1, z) => [
  [x0, y0, z],
  [x1, y0, z],
  [x1, y1, z],
  [x0, y1, z],
]

function podium(d, floor) {
  const m = MARBLE
  const inner = BREADTH - CHEEK
  d.face(level(0, BREADTH, 0, DEPTH, PODIUM), floor)
  d.line(
    [
      [0, 0, PODIUM],
      [0, DEPTH, PODIUM],
      [BREADTH, DEPTH, PODIUM],
    ],
    m.line,
    OUTLINE,
  )
  d.face(front(CHEEK, inner, 0, 0, PODIUM), m.lit)
  d.face(flank(CHEEK, -REACH, 0, 0, PODIUM), m.side)

  const rise = (i) => (PODIUM * i) / (STEPS + 1)
  const tread = (i) => (-REACH * (STEPS - i)) / (STEPS + 0.6)
  for (let i = STEPS - 1; i >= 0; i--) {
    d.face(level(CHEEK, inner, tread(i), tread(i + 1), rise(i + 1)), m.side)
    d.face(front(CHEEK, inner, tread(i), rise(i), rise(i + 1)), m.lit)
    d.line(
      [
        [CHEEK, tread(i), rise(i + 1)],
        [inner, tread(i), rise(i + 1)],
      ],
      m.line,
      INNER,
    )
  }
  d.line(
    [
      [CHEEK, 0, PODIUM],
      [inner, 0, PODIUM],
    ],
    m.line,
    INNER,
  )
  // Where the steps meet the left wall.
  const profile = [[CHEEK, -REACH, 0]]
  for (let i = 0; i < STEPS; i++)
    profile.push([CHEEK, tread(i), rise(i)], [CHEEK, tread(i), rise(i + 1)])
  profile.push([CHEEK, 0, rise(STEPS)], [CHEEK, 0, PODIUM])
  d.line(profile, m.line, INNER)
  d.line(
    [
      [CHEEK, tread(0), 0],
      [inner, tread(0), 0],
    ],
    m.line,
    OUTLINE,
  )

  for (const x of [0, inner]) {
    d.face(level(x, x + CHEEK, -REACH, 0, PODIUM), m.top)
    // The left wall's outer edge is the podium's own; the right's is within the drawing.
    d.line(
      [
        [x, x ? 0 : DEPTH, PODIUM],
        [x, -REACH, PODIUM],
      ],
      m.line,
      x ? INNER : OUTLINE,
    )
    d.face(front(x, x + CHEEK, -REACH, 0, PODIUM), m.lit, m.line, OUTLINE)
  }
  d.line(
    [
      [CHEEK, -REACH, PODIUM],
      [CHEEK, 0, PODIUM],
    ],
    m.line,
    INNER,
  )
  d.face(flank(BREADTH, -REACH, DEPTH, 0, PODIUM), m.side, m.line, OUTLINE)
}

function block(d, m, x, y, half, z0, z1) {
  d.face(level(x - half, x + half, y - half, y + half, z1), m.top, m.line, INNER)
  d.face(flank(x + half, y - half, y + half, z0, z1), m.side, m.line, INNER)
  d.face(front(x - half, x + half, y - half, z0, z1), m.lit, m.line, INNER)
}

/** A column on its base, under its capital: tapered, its right side in shade. */
function column(d, m, x, y) {
  const [radius, neck, half] = [0.5, 0.43, 0.68]
  const [u] = project([x, y, 0])
  const [, foot] = project([x, y, PODIUM + 0.45])
  const [, top] = project([x, y, CAPITAL - 0.5])
  // The foot's near rim, from one share of the radius to another.
  const rim = (from, to) =>
    Array.from({ length: 13 }, (_, i) => {
      const c = from + ((to - from) * i) / 12
      return [u + radius * c, foot + 0.16 * Math.sqrt(Math.max(0, 1 - c * c))]
    })
  const right = [u + neck, top]
  const left = [u - neck, top]
  block(d, m, x, y, half, PODIUM, PODIUM + 0.4)
  d.flat({ points: [...rim(-1, 1), right, left], fill: m.lit })
  d.flat({ points: [...rim(0.2, 1), right, [u + neck * 0.2, top]], fill: m.side })
  d.flat({ points: [left, ...rim(-1, 1), right], line: m.line, width: INNER, open: true })
  block(d, m, x, y, half, CAPITAL - 0.55, CAPITAL)
}

function beam(d, m, width) {
  d.face(flank(BREADTH, 0, DEPTH, CAPITAL, EAVE), m.side, m.line, width)
  d.face(front(0, BREADTH, 0, CAPITAL, EAVE), m.lit, m.line, width)
}

/** The temple, known. */
function known() {
  const d = drawing()
  const m = MARBLE
  podium(d, m.top)

  // The hall: its front in the porch's shadow, half-columns along its flank.
  d.face(front(0, BREADTH, HALL, PODIUM, CAPITAL), v('porch'))
  d.face(flank(BREADTH, HALL, DEPTH, PODIUM, CAPITAL), m.side, m.line, INNER)
  const [half, n] = [0.95, 4]
  for (let i = 0; i < n; i++) {
    const y = HALL + ((DEPTH - HALL - half) * i) / (n - 1)
    d.face(flank(BREADTH, y, y + half, PODIUM, CAPITAL), m.top)
    for (const edge of [y, y + half])
      if (edge > HALL + 0.01 && edge < DEPTH - 0.01)
        d.line(
          [
            [BREADTH, edge, PODIUM],
            [BREADTH, edge, CAPITAL],
          ],
          m.line,
          round(INNER * 0.7),
        )
  }
  d.line(
    [
      [BREADTH, HALL, PODIUM],
      [BREADTH, DEPTH, PODIUM],
      [BREADTH, DEPTH, CAPITAL],
    ],
    m.line,
    OUTLINE,
  )
  d.line(
    [
      [BREADTH, HALL, PODIUM],
      [BREADTH, HALL, CAPITAL],
    ],
    m.line,
    INNER,
  )

  column(d, m, COLUMNS[3], 4.45)
  for (const x of COLUMNS) column(d, m, x, ROW)
  beam(d, m, OUTLINE)

  d.face(ROOF, v('tile'))
  // The seams stop short of the ridge and the eave.
  const slope = (y, k) => [
    BREADTH + OVERSAIL + (BREADTH / 2 - BREADTH - OVERSAIL) * k,
    y,
    EAVE + (RIDGE - EAVE) * k,
  ]
  for (let i = 1; i < 7; i++) {
    const y = ROOF_FRONT + ((ROOF_BACK - ROOF_FRONT) * i) / 7
    d.line([slope(y, 0.05), slope(y, 0.95)], v('tile-shade'), INNER)
  }
  d.line([...ROOF, ROOF[0]], m.line, OUTLINE)

  // The painted gable, its sides parallel to the pediment's: both have one incentre.
  const halfWidth = BREADTH / 2 + OVERSAIL
  const rise = RIDGE - EAVE
  const r = (halfWidth * rise) / (halfWidth + Math.hypot(halfWidth, rise))
  const inset = 1 - 0.44 / r
  d.face(
    GABLE.map(([x, z]) => [x, ROOF_FRONT, z]),
    m.lit,
    m.line,
    OUTLINE,
  )
  d.face(
    GABLE.map(([x, z]) => [
      BREADTH / 2 + (x - BREADTH / 2) * inset,
      ROOF_FRONT,
      EAVE + r + (z - EAVE - r) * inset,
    ]),
    v('tile-shade'),
  )
  return d.shapes
}

/**
 * The same temple with its form a guess: the podium stands, since it was there, and the
 * rest is faint within a broken line. No tint lies over another, or it would darken.
 */
function guessed() {
  const d = drawing()
  d.face(flank(BREADTH, 0, DEPTH, 0, EAVE), v('ghost-flank'))
  d.face(front(0, BREADTH, 0, 0, EAVE), v('ghost-front'))
  podium(d, v('floor'))
  for (const x of COLUMNS) column(d, GHOST, x, ROW)
  beam(d, GHOST, INNER)
  d.face(ROOF, v('ghost-roof'))
  d.face(
    GABLE.map(([x, z]) => [x, ROOF_FRONT, z]),
    v('ghost-front'),
  )
  const edge = (a, b) => d.line([a, b], 'currentColor', BROKEN, true)
  const [eave, ridge, ridgeBack, eaveBack] = ROOF
  const farEave = [-OVERSAIL, ROOF_FRONT, EAVE]
  edge(farEave, eave)
  edge(farEave, ridge)
  edge(ridge, eave)
  edge(ridge, ridgeBack)
  edge(eave, eaveBack)
  edge(ridgeBack, eaveBack)
  edge([BREADTH, DEPTH, PODIUM + 0.35], [BREADTH, DEPTH, EAVE - 0.7])
  return d.shapes
}

// --- the houses ----------------------------------------------------------------------

/** Each floor's window sills, above the shops. */
const SILLS = [3.7, 6.5, 9.3]
const HOUSE_DEPTH = 8.5

/** Three houses in a street, shops below, quieter in tone than the temple. */
function generated() {
  const d = drawing()
  const line = v('house-line')
  const opening = v('house-opening')

  const shop = (x) => {
    const r = 0.85
    const arch = Array.from({ length: 25 }, (_, i) => {
      const t = Math.PI * (1 - i / 24)
      return [x + r * Math.cos(t), 0, 1.5 + r * Math.sin(t)]
    })
    d.face([[x - r, 0, 0], ...arch, [x + r, 0, 0]], opening)
  }

  const house = (x0, x1, height, flankSills) => {
    const [half, tall] = [0.46, 1.35]
    const ridge = height + 2.1
    const middle = HOUSE_DEPTH / 2
    d.face(
      [
        [x1, 0, 0],
        [x1, HOUSE_DEPTH, 0],
        [x1, HOUSE_DEPTH, height],
        [x1, middle, ridge],
        [x1, 0, height],
      ],
      v('plaster-shade'),
      line,
      OUTLINE,
    )
    d.face(front(x0, x1, 0, 0, height), v('plaster'), line, OUTLINE)
    for (const side of [-1, 1]) {
      const x = (x0 + x1) / 2 + side * (x1 - x0) * 0.235
      shop(x)
      for (const z of SILLS)
        if (z + 1.8 < height) d.face(front(x - half, x + half, 0, z, z + tall), opening)
    }
    for (const z of flankSills)
      for (const y of [HOUSE_DEPTH * 0.28, HOUSE_DEPTH * 0.72])
        d.face(flank(x1, y - half, y + half, z, z + tall), opening)
    // Over the shops, which reach the ground.
    d.line(
      [
        [x0, 0, height],
        [x0, 0, 0],
        [x1, 0, 0],
        [x1, 0, height],
      ],
      line,
      OUTLINE,
    )

    const [over, thick] = [0.5, 0.5]
    const verge = x1 + 0.25
    const eave = height - 0.25
    d.face(
      [
        [x0, -over, eave],
        [verge, -over, eave],
        [verge, middle, ridge],
        [x0, middle, ridge],
      ],
      v('house-tile'),
      line,
      OUTLINE,
    )
    d.face(
      [
        [verge, -over, eave],
        [verge, middle, ridge],
        [verge, HOUSE_DEPTH + over, eave],
        [verge, HOUSE_DEPTH + over, eave - thick],
        [verge, middle, ridge - thick],
        [verge, -over, eave - thick],
      ],
      v('house-tile-shade'),
      line,
      INNER,
    )
  }

  house(0, 5.8, 8.9, [])
  house(5.8, 11.6, 11.7, [9.3])
  house(11.6, 17.4, 6.1, [3.7])
  return d.shapes
}

// --- the file ------------------------------------------------------------------------

const component = (name, shapes) =>
  `export const ${name} = () => (<>\n${paths(shapes)}\n</>)`

const source = `// Drawn by scripts/draw-buildings.mjs: change that and run \`npm run icons\`.

/** The box every building is drawn in. */
export const BUILDING_BOX = { width: ${WIDTH}, height: ${HEIGHT} }

${component('Temple', known())}

${component('GuessedTemple', guessed())}

${component('Houses', generated())}
`

const config = await prettier.resolveConfig(OUT)
writeFileSync(OUT, await prettier.format(source, { ...config, filepath: OUT }))
console.log(OUT)
