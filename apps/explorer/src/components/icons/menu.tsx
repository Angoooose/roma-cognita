import type { ComponentProps } from 'react'
import { Icon, SOLID } from '@/components/icons/Icon.tsx'

type Props = ComponentProps<typeof Icon>

export const SearchIcon = (props: Props) => (
  <Icon {...props}>
    <circle cx="7.6" cy="7.6" r="5.6" />
    <path d="M11.6 11.6 16.4 16.4" strokeWidth="1.7" />
  </Icon>
)

export const SourcesIcon = (props: Props) => (
  <Icon {...props}>
    <path d="M9 4.7C7.4 3.5 4.9 3 1.6 3.1V14.1C4.9 14 7.4 14.5 9 15.7C10.6 14.5 13.1 14 16.4 14.1V3.1C13.1 3 10.6 3.5 9 4.7V15.2" />
  </Icon>
)

/** A town's dot, a seat's diamond and a colour, each on its line. */
export const LegendIcon = (props: Props) => (
  <Icon {...props}>
    <circle cx="3.4" cy="3.6" r="1.75" {...SOLID} />
    <path d="M3.4 6.75 5.65 9 3.4 11.25 1.15 9ZM1.8 12.8H5V16H1.8Z" {...SOLID} />
    <path d="M8.2 3.6H16.4M8.2 9H16.4M8.2 14.4H16.4" />
  </Icon>
)

/** The ring that marks an event on the map. */
export const EventsIcon = (props: Props) => (
  <Icon {...props}>
    <circle cx="9" cy="9" r="6.4" />
    <circle cx="9" cy="9" r="1.8" {...SOLID} />
  </Icon>
)

/** The i has serifs, as the text beside it does. */
export const AboutIcon = (props: Props) => (
  <Icon {...props}>
    <circle cx="9" cy="9" r="7.4" />
    <circle cx="9" cy="5.6" r="1" {...SOLID} />
    <path d="M7.3 7.7H9.7V12H10.9V12.9H7.1V12H8.3V8.6H7.3Z" {...SOLID} />
  </Icon>
)
