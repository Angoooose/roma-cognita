/**
 * What the bridges are drawn from, whole (monuments.ts `bridge`) or being built
 * (bridgeworks.ts): their measures, their decks and approaches, and the timber bridge.
 */
import { EXAGGERATION } from '@roma-cognita/world'
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { C, type Pt } from './builder.ts'
import { beam, lag } from './works.ts'

/**
 * A bridge along its length (v, from bank to bank), `w` wide, built as its sources give
 * it (pipeline bridges.ts): arches of the given spans springing from piers with
 * pointed cutwaters, a small flood arch through a pier where it had one, abutments to
 * its full length, and the deck its design sets — clearing its arches, coming down on
 * ramps to its banks and running on as its approaches. The river and the ground are
 * fitted to it, not it to them. A timber bridge (the Sublicius) is another thing
 * (`timberBridge`).
 */
export interface Bridge {
  /** The arches' spans, bank to bank, metres; and the piers' widths between them. */
  spans: number[]
  piers: number[]
  /** How high each arch rises for its span: a half for a semicircle, less for a flattened one. */
  rise?: number
  /** How deep each wide arch's ring of stones is, metres, where it is known. */
  ring?: number
  /** A flood arch through each pier, of this span; and how deep its ring is. */
  flood?: number
  floodRing?: number
  /** A timber bridge on trestles of piles (`timberBridge`). */
  timber?: boolean
  /** Whether a timber bridge stands on footings of masonry; without, it is a plain footbridge on driven piles. */
  footings?: boolean
  /** Faced in travertine, its piers and the undersides of its arches in grey peperino. */
  dressed?: boolean
  /** Dressed in one stone throughout, the undersides of its arches too. */
  oneStone?: boolean
  /** Its parapet of bronze rails between posts with four-faced heads, not a wall. */
  herms?: boolean
  /** Pilasters framing its flood arch. */
  pilasters?: boolean
  /** Its builder's name cut on the rings of its arches, on both faces. */
  text?: boolean
  /** The water's surface over its ground, metres (from the model). */
  water?: number
  /**
   * Its deck over its ground every metre along it from `from` (this frame's u), and
   * where its ramps come down to its banks; and each arch's springing (from the model).
   */
  deck?: { from: number; z: number[]; ramps: [number, number] }
  springs?: number[]
}

/** A flood arch's span through a pier `p` wide, whose sides must hold it. */
export const floodOf = (d: Bridge, p: number) => Math.min(d.flood ?? 0, p * 0.65)

/**
 * An arch's ring `x` metres deep at its crown, in a bridge's frame, whose heights are drawn
 * out with the ground's: so it reads as deep there as at its springing.
 */
export const risen = (x: number) => x / EXAGGERATION

/** A bridge's deck over its frame along it (`Bridge.deck`), or level where the model set none; its ends and its ramps' feet. */
export function deckOf(d: Bridge, l: number, wl: number) {
  const flat = wl + 8
  const { from, z, ramps } = d.deck ?? {
    from: -l / 2,
    z: [flat, flat],
    ramps: [-l / 2, l / 2] as Pt,
  }
  const deck = (u: number) => {
    const f = Math.min(z.length - 1, Math.max(0, u - from))
    const i = Math.min(z.length - 2, Math.floor(f))
    return z[i] + (z[i + 1] - z[i]) * (f - i)
  }
  return { deck, ends: [from, from + z.length - 1] as Pt, ramps }
}

/**
 * The timber bridge's carpentry, metres. Its piles' section, their pairs, slope and
 * cross-beams follow the one Roman timber bridge described by its builder (Caesar,
 * Gallic War 4.17: piles a foot and a half thick in pairs two feet apart, sloping with
 * and against the stream, beams two feet thick between them); its footings' and rails'
 * sizes, how far its planks run onto the bank (`landing`) and its ramps' kerbs are guesses.
 */
const TIMBER = {
  pile: 0.44,
  pair: 0.6,
  splay: 1.5,
  beam: 0.55,
  string: 0.34,
  plank: 0.14,
  rail: 1.05,
  landing: 1.5,
  kerb: 0.35,
  kerbWide: 0.4,
  footing: { wide: 2.6, over: 1.1, point: 2 },
}

/**
 * How a bridge's approach ends, metres: its surface runs on this far past its end, down
 * this far into the ground. Seen from far off the ground is laid 1 m low (`under`,
 * shading.ts), so it goes deeper than that; it is short, or it would show as a flap.
 */
const TOE = { run: 1.6, down: 1.2 }

/** The end of an approach (`TOE`) from `u` out, `s` its way, `h` its half-width. */
export function toe(S: Frame, u: number, s: number, h: number, z: number, c: THREE.Color) {
  const [q, y] = [u + s * TOE.run, z - TOE.down]
  S.quad([u, -h, z], [q, -h, y], [q, h, y], [u, h, z], c)
}

/** A plain footbridge's: one pile either side of each trestle, driven into the bed, and lighter timbers. Guesses. */
const FOOTBRIDGE: typeof TIMBER = {
  ...TIMBER,
  pile: 0.34,
  pair: 0,
  splay: 0.7,
  beam: 0.34,
  string: 0.28,
  plank: 0.1,
  rail: 0.95,
}

/** How much of a timber bridge stands while it is mended: its trestles and the bays between, by number. */
export interface Mending {
  bay: (j: number) => 'whole' | 'strung' | 'none'
  trestle: (j: number) => 'new' | 'broken'
}

/**
 * A timber bridge: trestles on low footings of masonry in the stream, or in its bed
 * (`footings`), each two pairs of piles or two piles leaning in to a cross-beam, a tie and braces between them; long beams from
 * trestle to trestle, propped near their ends; a deck of planks; and a post and rail
 * either side. On its banks its planks give onto a ramp of earth held by masonry; a
 * footbridge's run on over them on trestles to where the ground meets it.
 */
export function timberBridge(
  S: Frame,
  d: Bridge,
  w: number,
  wl: number,
  T: number,
  deck: (u: number) => number,
  [uA, uB]: Pt,
  mending?: Mending,
) {
  const light = d.footings === false
  // Timber newly cut is paler.
  const wood = mending ? PART.timber.clone().lerp(PART.wood, 0.6) : PART.timber
  const pale = mending ? PART.wood.clone().lerp(C.travertine, 0.25) : PART.wood
  const stone = C.tufa
  const bay = mending?.bay ?? (() => 'whole' as const)
  const K = light ? FOOTBRIDGE : TIMBER
  const n = d.spans.length
  const h = w / 2
  // The planks across it, a pace of them in one tone and the next in another, so they
  // read; and its edges.
  const worn = [pale.clone().lerp(C.paving, 0.18), pale.clone().lerp(wood, 0.25)]
  // A footbridge's run on over its banks, to the ends of its deck.
  const [pA, pB] = light ? [uA, uB] : [-T / 2 - K.landing, T / 2 + K.landing]
  const count = Math.round(pB - pA)
  const bayOf = (u: number) =>
    bay(Math.min(n - 1, Math.max(0, Math.floor(((u + T / 2) / T) * n))))
  for (let k = 0; k < count; k++) {
    const [a, b] = [pA + ((pB - pA) * k) / count, pA + ((pB - pA) * (k + 1)) / count]
    if (bayOf((a + b) / 2) !== 'whole') continue
    const [za, zb] = [deck(a), deck(b)]
    S.quad([a, -h, za], [b, -h, zb], [b, h, zb], [a, h, za], worn[k % 2])
    for (const v of [-h, h])
      S.quad([a, v, za - K.plank], [b, v, zb - K.plank], [b, v, zb], [a, v, za], wood)
    S.quad(
      [a, -h, za - K.plank],
      [b, -h, zb - K.plank],
      [b, h, zb - K.plank],
      [a, h, za - K.plank],
      wood,
    )
  }
  // The ramps past its ends: earth between walls that run down into the banks and stand
  // a kerb's height over it.
  for (const [a, b] of light
    ? []
    : [
        [uA, -T / 2],
        [T / 2, uB],
      ]) {
    const m = Math.max(1, Math.ceil((b - a) / 2))
    for (let k = 0; k < m; k++) {
      const [p, q] = [a + ((b - a) * k) / m, a + ((b - a) * (k + 1)) / m]
      const [zp, zq] = [deck(p) - K.plank, deck(q) - K.plank]
      S.quad([p, -h, zp], [q, -h, zq], [q, h, zq], [p, h, zp], C.bankTop)
      // No kerb under the planks, nor on the level where the way comes in.
      const kerb = (u: number) =>
        u < pA || u > pB
          ? K.kerb * Math.min(1, Math.max(0, deck(u) - deck(u < 0 ? uA : uB)))
          : 0
      const [tp, tq] = [zp + kerb(p), zq + kerb(q)]
      for (const s of [-1, 1]) {
        const [v, i] = [s * h, s * (h - K.kerbWide)]
        S.quad([p, v, wl - 4], [q, v, wl - 4], [q, v, tq], [p, v, tp], stone)
        S.quad([p, i, zp], [q, i, zq], [q, i, tq], [p, i, tp], stone)
        S.quad([p, v, tp], [q, v, tq], [q, i, tq], [p, i, tp], stone)
      }
    }
    for (const u of [a, b])
      S.quad(
        [u, -h + 0.15, wl - 4],
        [u, h - 0.15, wl - 4],
        [u, h - 0.15, deck(u) - K.plank],
        [u, -h + 0.15, deck(u) - K.plank],
        stone,
      )
  }
  toe(S, uA, -1, h, deck(uA) - K.plank, C.bankTop)
  toe(S, uB, 1, h, deck(uB) - K.plank, C.bankTop)
  const at = (j: number) => -T / 2 + (T * j) / n
  // Under the planks the long beams, under those the cross-beam.
  const strung = (u: number) => deck(u) - K.plank - K.string / 2
  const capped = (u: number) => strung(u) - K.string / 2 - K.beam / 2
  // Its trestles: a footbridge's go on over its banks at the same stride.
  const past = (e: number) => (light ? Math.floor((Math.abs(e) - T / 2 - 1) / (T / n)) : 0)
  const [j0, j1] = [-past(uA), n + past(uB)]
  for (let j = j0; j <= j1; j++) {
    const u = at(j)
    const top = capped(u)
    const bank = !light && (j === 0 || j === n)
    const foot = light ? wl - 2.5 : wl + 0.8
    if (!bank) {
      if (!light) {
        const [a, o] = [K.footing.wide / 2, h + K.splay + K.footing.over]
        S.prism(
          [
            [u - a, -o],
            [u, -o - K.footing.point],
            [u + a, -o],
            [u + a, o],
            [u, o + K.footing.point],
            [u - a, o],
          ],
          wl - 3,
          foot,
          stone,
          stone.clone().lerp(C.paving, 0.4),
        )
      }
      const lean = (z: number) => h - 0.35 + K.splay * ((top - z) / (top - foot))
      if (mending?.trestle(j) === 'broken') {
        // Its piles snapped off at any height, and here and there a tie still hanging.
        for (const s of [-1, 1])
          for (const e of [-1, 1]) {
            const k = j * 4 + s + e * 0.5
            const z = foot + (top - foot) * (0.12 + lag(k) * 0.55)
            beam(
              S,
              [u + (e * K.pair) / 2, s * lean(foot), foot],
              [
                u + (e * K.pair) / 2 + (lag(k + 9) - 0.5) * 0.8,
                s * lean(z) - lag(k + 5) * 0.5,
                z,
              ],
              K.pile,
              PART.timber,
            )
          }
        if (lag(j * 3) < 0.6)
          beam(
            S,
            [u + 0.3, -lean(foot) + 0.2, foot + 0.9],
            [u + 1.1, lean(foot) * 0.5, foot + 0.1],
            0.3,
            PART.timber,
          )
        continue
      }
      for (const s of [-1, 1])
        for (const e of K.pair ? [-1, 1] : [0])
          beam(
            S,
            [u + (e * K.pair) / 2, s * lean(foot), foot],
            [u + (e * K.pair) / 2, s * lean(top), top],
            K.pile,
            wood,
          )
      const [low, high] = [light ? wl + 0.35 : foot + (top - foot) * 0.12, top - 0.35]
      const tie = light ? low : foot + (top - foot) * 0.5
      const over = light ? 0.3 : 0.5
      beam(
        S,
        [u, -lean(tie) - over, tie],
        [u, lean(tie) + over, tie],
        light ? 0.22 : 0.32,
        wood,
      )
      for (const s of [-1, 1])
        beam(
          S,
          [u + s * 0.12, -s * lean(low), low],
          [u + s * 0.12, s * lean(high), high],
          light ? 0.18 : 0.24,
          pale,
        )
    }
    const out = light ? 0.3 : 0.6
    beam(S, [u, -h - out, top], [u, h + out, top], K.beam, wood)
    if (j === j1 || bay(j) === 'none') continue
    // The long beams of this bay, and the props under the outer two of a great one.
    const q = at(j + 1)
    const m = (u + q) / 2
    const lines = light ? [-h + 0.35, 0, h - 0.35] : [-h + 0.35, -h / 3, h / 3, h - 0.35]
    for (const v of lines)
      for (const [a, b] of [
        [u, m],
        [m, q],
      ])
        beam(S, [a, v, strung(a)], [b, v, strung(b)], K.string, wood)
    for (const v of light ? [] : [-h + 0.35, h - 0.35])
      for (const [a, s] of [
        [u, 1],
        [q, -1],
      ])
        if (Math.abs(a) < T / 2 - 1)
          beam(
            S,
            [a + s * 0.3, v * 1.06, capped(a) - 1.5],
            [a + s * 2.6, v, strung(a + s * 2.6) - 0.1],
            0.22,
            pale,
          )
  }
  const [rA, rB] = [pA, pB]
  const posts = Math.round((rB - rA) / 2.75)
  for (const v of [-h + 0.12, h - 0.12])
    for (let k = 0; k <= posts; k++) {
      const u = rA + ((rB - rA) * k) / posts
      if (bayOf(u) !== 'whole') continue
      beam(S, [u, v, deck(u)], [u, v, deck(u) + K.rail + 0.08], 0.16, wood)
      if (k === posts) continue
      const q = rA + ((rB - rA) * (k + 1)) / posts
      if (bayOf(q) !== 'whole') continue
      for (const z of light ? [K.rail] : [K.rail * 0.5, K.rail])
        beam(S, [u, v, deck(u) + z], [q, v, deck(q) + z], 0.11, pale)
    }
}
