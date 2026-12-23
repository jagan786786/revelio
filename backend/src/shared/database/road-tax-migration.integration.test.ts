/** 0013 replaces Telangana's road tax: only the rules it knows, never an admin's change. */
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg, { type Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrate, MIGRATIONS_DIR } from "./migrator.js";
import { createPool } from "./pool.js";

const BEFORE = "0013";
let admin: Pool;
let pool: Pool;
let name: string;
let earlier: string;

beforeEach(async () => {
  const adminUrl = process.env.TEST_DATABASE_URL ?? "";
  admin = createPool({ connectionString: adminUrl, max: 1 });
  name = `fairquote_test_upgrade_${Date.now()}`;
  const createSql = `CREATE DATABASE ${pg.escapeIdentifier(name)}`;
  await admin.query(createSql);
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  pool = createPool({ connectionString: url.toString(), max: 2 });

  earlier = await mkdtemp(join(tmpdir(), "migrations-"));
  const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file < BEFORE);
  for (const file of files) await cp(join(MIGRATIONS_DIR, file), join(earlier, file));
  await migrate(pool, earlier);
});
afterEach(async () => {
  await pool.end();
  const dropSql = `DROP DATABASE ${pg.escapeIdentifier(name)} WITH (FORCE)`;
  await admin.query(dropSql);
  await admin.end();
  await rm(earlier, { recursive: true });
});

const live = async () =>
  (
    await pool.query<{ rate: number }>(
      `SELECT rate_bps AS rate FROM tax_rules
        WHERE component = 'road_tax' AND owner_type = 'individual' AND withdrawn_at IS NULL
        ORDER BY price_min_paise, lower(valid_during)`,
    )
  ).rows.map((row) => row.rate);

describe("migration 0013", () => {
  it("replaces the rates it shipped with, keeping the old rows", async () => {
    expect(await live()).toEqual([1400, 1700, 1800]);
    await expect(migrate(pool)).resolves.toContain("0013");
    expect(await live()).toEqual([1300, 1400, 1800, 2000, 2100]);
    const { rowCount } = await pool.query(
      `SELECT 1 FROM tax_rules WHERE component = 'road_tax' AND withdrawn_at IS NOT NULL`,
    );
    expect(rowCount).toBe(3);
  });

  it("stops, changing nothing, when an admin has scheduled a new rate", async () => {
    await pool.query(
      `WITH old AS (
         UPDATE tax_rules SET valid_during = daterange(lower(valid_during), '2027-02-01')
          WHERE component = 'road_tax' AND rate_bps = 1700 RETURNING *)
       INSERT INTO tax_rules
         (jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise,
          owner_type, formula, rate_bps, valid_during, source_reference, replaces_id)
       SELECT jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise,
              owner_type, formula, 1900, daterange('2027-02-01', NULL), 'New order', id FROM old`,
    );
    await expect(migrate(pool)).rejects.toThrow(/changed on the admin page/);
    expect(await live()).toEqual([1400, 1700, 1900, 1800]);
  });
});
