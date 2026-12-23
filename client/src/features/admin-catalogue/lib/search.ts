/** Every word of the search is somewhere in the fields: "metro miya" finds Metro Motors, Miyapur. */
export function matches(search: string, ...fields: string[]): boolean {
  const text = fields.join(" ").toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
