import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, it } from "vitest";

/** `d` is the dealers table in every query that locks one with something else (branch-access.ts). */
it("every query that locks a dealer with something of theirs locks the dealer first", async () => {
  const root = join(import.meta.dirname, "../../../src");
  const files = (await readdir(root, { recursive: true })).filter((file) => file.endsWith(".ts"));
  const locks: string[] = [];
  for (const file of files) {
    const source = await readFile(join(root, file), "utf8");
    for (const [statement] of source.matchAll(/`[^`]*\bJOIN dealers d\b[^`]*`/g)) {
      const locked = [...statement.matchAll(/FOR (?:SHARE|UPDATE) OF ([a-z, ]+)/g)]
        .flatMap(([, names = ""]) => names.split(","))
        .map((name) => name.trim());
      if (locked.includes("d")) locks.push(`${file}: ${locked[0] ?? ""}`);
    }
  }
  expect(locks.length).toBeGreaterThanOrEqual(4);
  expect(locks.filter((lock) => !lock.endsWith(": d"))).toEqual([]);
});
