/**
 * The Aqua Virgo's arches across the Campus Martius going up, 22 to 20 BCE, and the tank they
 * ended at. The water first ran on 9 June 19 (Frontinus 1.10); when the arches were begun is
 * not recorded, and three years are a guess. The arches themselves are the builder's
 * (`Builder.arch`), of the stones and sizes Ashby gives.
 *
 * Guessed: that the work went from the hill towards the Saepta, the timber frames under the
 * arches, and the tank, of which "we cannot point to remains" (Ashby 1935, p. 182).
 */
import { type Aqueduct, type Builder, C, STONE } from './builder.ts'
import { Frame, PART } from './architecture.ts'
import { cart } from './harbour.ts'
import { centering, hoist, lag, scaffold, SITE_COLOURS as SITE } from './works.ts'
import { ashlar, clutter, COL, heap, pit, stack } from './stuffs.ts'

/** The share of its piers up to their arches, and of its arches closed, in each year. */
const YEAR = { piers: [0.34, 0.72, 1], arches: [0.16, 0.55, 0.93] }

/** Every bay of its arcade, from the hill down: pier to pier. */
function bays(aq: Aqueduct) {
  return aq.runs.flatMap((r) =>
    r.kind === 'arcade' ? r.pts.slice(1).map((q, i) => [r.pts[i], q]) : [],
  )
}

const along = (p: number[], q: number[]) => {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
  return { L, u: [(q[0] - p[0]) / L, (q[1] - p[1]) / L] }
}

export function virgoWorks(b: Builder, aq: Aqueduct, [first, last]: [number, number]) {
  const all = bays(aq)
  const d = aq.size
  for (let y = first; y <= last; y++) {
    b.dates = [y, y, 1, 0]
    const i = Math.max(0, YEAR.piers.length - 1 - (last - y))
    const [closed, up] = [YEAR.arches[i] * all.length, YEAR.piers[i] * all.length]
    for (const [k, [p, q]] of all.entries()) {
      const { L, u } = along(p, q)
      const base = Math.min(p[2], q[2])
      const high = p[3] - p[2]
      const spring = high - d.band - d.span / 2
      // A frame with its u along the line, at the pier.
      const F = new Frame(b, p[0], p[1], Math.atan2(-u[1], u[0]), p[2])
      const w = d.width / 2
      if (k <= closed) {
        b.pier(p, u, d, p[3])
        b.arch(p, q, d, base)
        // The channel follows a little behind the arches.
        if (k < closed - 5)
          b.channel(p, q, d.width - 0.4, 0, 1.7, base, C.marciaChannel, C.aqueductCap)
      } else if (k <= up) {
        b.pier(p, u, d, p[3])
        // The next few arches stand on their frames.
        if (k < closed + 5)
          centering(F, d.pier / 2, L - d.pier / 2, -w, d.width, spring, high - d.band)
      } else if (k < up + 8) {
        const z = Math.max(0.5, spring * (1 - (k - up) / 9) * (0.7 + lag(k) * 0.3))
        ashlar(F, [-d.pier / 2, d.pier / 2, -w, w], 0, z, 0.55, C.peperino)
      } else if (k < up + 22) {
        F.box(-d.pier / 2 - 0.3, d.pier / 2 + 0.3, -w - 0.3, w + 0.3, 0, 0.12, COL.pit)
      }
    }
    // The yard goes with the work: poles, a crane, stone and lime beside the next arches.
    const at = Math.min(all.length - 1, Math.round(closed + 2))
    const [p, q] = all[at]
    const { u } = along(p, q)
    const F = new Frame(b, p[0], p[1], Math.atan2(-u[1], u[0]), p[2])
    const high = p[3] - p[2]
    clutter(F, () => {
      for (const s of [-1, 1])
        scaffold(
          F,
          [{ a: [-14, s * 3.3], b: [14, s * 3.3], inward: [0, -s], reach: 1.4 }],
          0,
          high + 0.8,
        )
      hoist(
        F,
        { foot: [8, 8], spread: [1, 0], head: [8, 1, high + 4] },
        C.tufaYellow,
        0,
        3,
        0.3,
      )
      for (let k = 0; k < 4; k++)
        stack(
          F.sub(-12 + k * 6, 7, 0.1 * k),
          k % 2 ? C.peperino : STONE.travertine.face,
          3,
          2,
          k + y,
        )
      heap(F.sub(22, 6.4), 2.2, 1.2, COL.pozzolana, 1)
      pit(F.sub(29, 7))
      cart(F.sub(16, 7, 1.4), true, 2)
    })
  }
}

/** The tank at its end, where the water was shared out: a plain vaulted block as high as the channel. */
export function castellum(b: Builder, aq: Aqueduct) {
  const run = aq.runs[aq.runs.length - 1]
  const [p, q] = run.pts.slice(-2)
  const { u } = along(p, q)
  const F = new Frame(b, q[0], q[1], Math.atan2(-u[1], u[0]), q[2])
  const h = q[3] - q[2] + 2.2
  const face = STONE.travertine.face
  F.box(-1.2, 8.4, -4.4, 4.4, -4, h, C.tufaYellow, face)
  F.box(-1.4, 8.6, -4.6, 4.6, -4, 0.9, C.peperino)
  F.box(-1.5, 8.7, -4.7, 4.7, h - 0.5, h, face, face, true)
  F.box(-1.4, 8.6, -4.6, 4.6, h * 0.62, h * 0.62 + 0.35, face, face, true)
  F.roof(-1.7, 8.9, -4.9, 4.9, h, { tiles: C.roofTemple, pitch: 0.3 })
  // Its door, and a trough on the street the overflow ran into.
  F.sub(8.4, 0, Math.PI / 2).door(0, 0, 1.3, 0, 2.5, face)
  for (const s of [-1, 1]) {
    F.box(1.5, 5.7, Math.min(s * 4.4, s * 6), Math.max(s * 4.4, s * 6), -0.5, 0.75, face)
    F.box(
      1.75,
      5.45,
      Math.min(s * 4.6, s * 5.75),
      Math.max(s * 4.6, s * 5.75),
      0.7,
      0.78,
      PART.water,
    )
    F.box(
      3.4,
      3.8,
      Math.min(s * 4.3, s * 4.8),
      Math.max(s * 4.3, s * 4.8),
      1.15,
      1.35,
      SITE.legs,
    )
  }
}
