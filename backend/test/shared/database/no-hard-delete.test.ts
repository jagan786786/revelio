/**
 * Rule: nothing is ever hard-deleted. Deleting sets `deleted_at` (soft delete), so no SQL in
 * the API may DELETE rows or TRUNCATE tables. Test and migration files are not scanned.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "../../../src");
const FORBIDDEN = /\bDELETE\s+FROM\b|\bTRUNCATE\b/i;

const sourceFiles = (root: string): string[] =>
  readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)));

const offendersIn = (root: string) =>
  sourceFiles(root).filter((file) => FORBIDDEN.test(readFileSync(join(root, file), "utf8")));

describe("soft delete only", () => {
  let fixture = "";
  afterEach(() => {
    if (fixture) rmSync(fixture, { recursive: true });
    fixture = "";
  });

  it("looks at the API's real source", () => {
    // Without this, a wrong path would scan nothing and pass for ever.
    expect(sourceFiles(SRC)).toContain("features/showrooms/repositories/offer-store.ts");
  });

  it("has no DELETE FROM or TRUNCATE in the API's SQL", () => {
    expect(offendersIn(SRC)).toEqual([]);
  });

  it.each(["DELETE FROM showroom_offers", "delete\n  from enquiries", "TRUNCATE price_checks"])(
    "catches %j",
    (sql) => {
      fixture = mkdtempSync(join(tmpdir(), "scan-"));
      mkdirSync(join(fixture, "nested"));
      writeFileSync(join(fixture, "nested/bad.ts"), `const SQL = \`${sql}\`;`);
      writeFileSync(join(fixture, "good.ts"), "const SQL = `UPDATE x SET deleted_at = now()`;");
      expect(offendersIn(fixture)).toEqual(["nested/bad.ts"]);
    },
  );
});
