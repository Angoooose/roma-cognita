import type { SVGProps } from 'react'

/**
 * The frame every menu icon is drawn in (DESIGN.md §8.3): an 18 px grid and one line of
 * 1.2, with flat ends and sharp corners. It takes the colour of the text it is in.
 */
export function Icon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeMiterlimit="8"
      aria-hidden
      {...props}
    />
  )
}

/** For the solid parts of an icon, which have no line round them. */
export const SOLID = { fill: 'currentColor', stroke: 'none' }
