/**
 * Each item once, where it came first. For lists read a page at a time whose items can move: one
 * that moved between two pages can be on both.
 */
export function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter(({ id }) => !seen.has(id) && seen.add(id));
}
