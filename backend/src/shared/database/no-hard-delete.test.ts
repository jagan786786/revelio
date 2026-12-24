/**
 * Rule: nothing is ever hard-deleted. Deleting sets `deleted_at` (soft delete), so no SQL in
 * the API may DELETE rows or TRUNCATE tables. Test and migration files are not scanned.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return name.endsWith(".ts") && !name.includes(".test.") ? [path] : [];
  });
}

describe("soft delete only", () => {
  it("has no DELETE FROM or TRUNCATE in the API's SQL", () => {
    const offenders = sourceFiles(join(import.meta.dirname, "../.."))
      .filter((file) => /\bDELETE\s+FROM\b|\bTRUNCATE\b/i.test(readFileSync(file, "utf8")))
      .map((file) => file.replace(join(import.meta.dirname, "../.."), "src"));
    expect(offenders).toEqual([]);
  });
});
