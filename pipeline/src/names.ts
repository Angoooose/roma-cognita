/**
 * What the map calls a place in the city of Rome: the English name marked preferred,
 * where English writers use it, otherwise the preferred (Latin) one (DESIGN.md §8.2).
 */
export function cityName(
  names: readonly { text: string; lang?: string; preferred?: boolean }[],
): string {
  const { text } =
    names.find((n) => n.lang === 'en' && n.preferred) ??
    names.find((n) => n.preferred) ??
    names[0]
  return text[0].toUpperCase() + text.slice(1)
}
