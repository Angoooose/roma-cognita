/**
 * What the map calls a place in the city of Rome: its English name where it has one,
 * otherwise the preferred (Latin) one (DESIGN.md §8.2).
 */
export function cityName(
  names: readonly { text: string; lang?: string; preferred?: boolean }[],
): string {
  const english = names.filter((n) => n.lang === 'en')
  const { text } =
    english.find((n) => n.preferred) ??
    english[0] ??
    names.find((n) => n.preferred) ??
    names[0]
  return text[0].toUpperCase() + text.slice(1)
}
