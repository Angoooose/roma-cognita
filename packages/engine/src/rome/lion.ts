/**
 * The Fallen Lion of Lysippus, which Agrippa carried off from Lampsacus and dedicated in his
 * grove "between the Lake and the Euripus" (Strabo 13.1.19). Only its name and its maker are
 * recorded. Guessed: that it was bronze, as Lysippus' statues were; its size, half as
 * big again as a lion; its plain base; and how it lay, sunk on its forelegs with its head going down.
 */
import type { Frame } from './architecture.ts'
import { PART } from './architecture.ts'
import { C } from './builder.ts'
import { type Carve, carver } from './statues.ts'

export function fallenLion(F: Frame, w: number, l: number) {
  const [U, V] = [w / 2, l / 2]
  // The base: two low steps, a die and its mouldings.
  F.box(-U - 0.5, U + 0.5, -V - 0.5, V + 0.5, -F.deep, 0.18, C.travertine)
  F.box(-U - 0.22, U + 0.22, -V - 0.22, V + 0.22, 0.18, 0.4, C.travertine)
  F.box(-U, U, -V, V, 0.4, 1.35, PART.statue)
  F.box(-U - 0.1, U + 0.1, -V - 0.1, V + 0.1, 0.4, 0.56, PART.statue)
  F.box(-U - 0.12, U + 0.12, -V - 0.12, V + 0.12, 1.22, 1.38, PART.statue)
  // The lion lies along the base, its head to its -u, seen from its left side.
  lion(carver(F.sub(0.2, 0, -Math.PI / 2), 0, 0, 1.38, 1.5, PART.bronze))
}

/** In heights of its shoulder standing: x across, y towards the head, z up. */
function lion(carve: Carve) {
  // The body: haunches still half up, the back falling to the shoulders.
  carve(
    [
      [0, -0.82, 0.38, 0.13, 0.15],
      [0, -0.7, 0.42, 0.2, 0.22],
      [0, -0.45, 0.41, 0.19, 0.21],
      [0, -0.15, 0.35, 0.18, 0.2],
      [0, 0.15, 0.32, 0.2, 0.24],
      [0, 0.38, 0.32, 0.19, 0.25],
      [0, 0.52, 0.32, 0.15, 0.2],
    ],
    { n: 12, smooth: 2 },
  )
  // The mane, in thick locks, over the neck and down between the forelegs.
  carve(
    [
      [0, 0.24, 0.42, 0.2, 0.2],
      [0, 0.42, 0.42, 0.25, 0.27],
      [0, 0.6, 0.35, 0.25, 0.27],
      [0, 0.74, 0.28, 0.2, 0.21],
    ],
    { n: 18, folds: 9, smooth: 2 },
  )
  // The head, turned down upon the paws: brow, cheeks, square muzzle.
  carve(
    [
      [0.02, 0.7, 0.33, 0.13, 0.14],
      [0.03, 0.83, 0.28, 0.135, 0.14],
      [0.04, 0.93, 0.21, 0.09, 0.1],
      [0.05, 1.01, 0.16, 0.075, 0.075],
      [0.05, 1.05, 0.14, 0.06, 0.055],
    ],
    { n: 10, smooth: 2 },
  )
  for (const s of [-1, 1]) {
    carve(
      [
        [s * 0.11, 0.76, 0.42, 0.045, 0.03],
        [s * 0.13, 0.76, 0.48, 0.02, 0.014],
      ],
      { n: 6 },
    )
    // The forelegs: one stretched out before him, the other bent under.
    carve(
      s > 0
        ? [
            [0.18, 0.36, 0.26, 0.09, 0.13],
            [0.21, 0.6, 0.14, 0.065, 0.08],
            [0.22, 0.9, 0.08, 0.055, 0.06],
            [0.22, 1.12, 0.06, 0.075, 0.055],
            [0.22, 1.2, 0.05, 0.06, 0.04],
          ]
        : [
            [-0.18, 0.36, 0.26, 0.09, 0.13],
            [-0.24, 0.52, 0.12, 0.07, 0.085],
            [-0.24, 0.72, 0.08, 0.06, 0.06],
            [-0.12, 0.78, 0.06, 0.06, 0.055],
          ],
      { n: 8, smooth: 2 },
    )
    // The hind legs: the thigh, the shank along the ground, the paw.
    carve(
      [
        [s * 0.17, -0.62, 0.4, 0.1, 0.2],
        [s * 0.22, -0.46, 0.22, 0.09, 0.14],
        [s * 0.24, -0.42, 0.1, 0.065, 0.08],
        [s * 0.24, -0.62, 0.07, 0.05, 0.055],
        [s * 0.24, -0.38, 0.05, 0.06, 0.045],
        [s * 0.24, -0.26, 0.045, 0.065, 0.045],
      ],
      { n: 8, smooth: 2 },
    )
  }
  // The tail, trailing off the back of the base, tufted.
  carve(
    [
      [0, -0.88, 0.4, 0.035, 0.035],
      [0.08, -1.0, 0.22, 0.028, 0.028],
      [0.2, -1.08, 0.06, 0.024, 0.024],
      [0.36, -1.02, 0.04, 0.024, 0.024],
      [0.46, -0.94, 0.04, 0.05, 0.04],
      [0.54, -0.88, 0.04, 0.012, 0.012],
    ],
    { n: 7, smooth: 2 },
  )
}
