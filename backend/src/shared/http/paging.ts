/**
 * Lists that grow for ever are read a page at a time by POSITION ("after this id"), never by
 * OFFSET: rows added meanwhile can't shift a page and hide or repeat one.
 *
 * Ask storage for one row more than a page; its presence says there is a next page, without
 * counting them all.
 */
type Identified = { id: string | number };

export type Page<T extends Identified> = { items: T[]; nextAfter: T["id"] | null };

export function toPage<T extends Identified>(found: T[], size: number): Page<T> {
  const items = found.slice(0, size);
  const last = items.at(-1);
  return { items, nextAfter: found.length > size && last ? last.id : null };
}
