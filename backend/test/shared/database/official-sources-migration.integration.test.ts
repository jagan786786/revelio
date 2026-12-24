/** 0017 gives official sources to the rules that 0003 made, never to an admin's. */
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pool } from "pg";
import { beforeEach, describe, expect, it } from "vitest";
import { migrate, MIGRATIONS_DIR } from "../../../src/shared/database/migrator.js";
import { createEmptyDatabase } from "../../../src/shared/testing/database.js";

const CARD = "RC smart card fee (indicative)";
let pool: Pool;
beforeEach(async ({ onTestFinished }) => {
  const db = await createEmptyDatabase();
  onTestFinished(() => db.drop());
  pool = db.pool;
  const earlier = await mkdtemp(join(tmpdir(), "migrations-"));
  onTestFinished(() => rm(earlier, { recursive: true }));
  const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file < "0017");
  for (const file of files) await cp(join(MIGRATIONS_DIR, file), join(earlier, file));
  await migrate(pool, earlier);
});
const sources = async (component: string) =>
  (
    await pool.query<{ source: string }>(
      `SELECT source_reference AS source FROM tax_rules
        WHERE component = $1::charge_component AND withdrawn_at IS NULL ORDER BY id`,
      [component],
    )
  ).rows.map((row) => row.source);

describe("migration 0017", () => {
  it("cites the law for the seeded rules, changing no amount", async () => {
    const amounts = () =>
      pool.query("SELECT id, rate_bps, amount_paise, valid_during FROM tax_rules ORDER BY id");
    const before = await amounts();
    await migrate(pool);
    expect((await amounts()).rows).toEqual(before.rows);
    for (const component of ["registration", "smart_card", "hypothecation", "tcs"]) {
      expect((await sources(component)).join()).not.toMatch(/indicative|Spinny|South First/);
    }
    expect((await sources("road_safety_cess")).join()).toContain("Act No. 8 of 2026");
  });

  it("leaves rules an admin added, replaced or checked as they are, whatever they cite", async () => {
    await pool.query(
      `INSERT INTO tax_rules
         (jurisdiction_level, jurisdiction_code, component, formula, amount_paise, fuels, priority,
          valid_during, source_reference, notes, added_by_admin)
       VALUES ('state', 'TG', 'smart_card', 'fixed', 100, '{cng}', 10, daterange('2026-01-01', NULL),
               $1, 'mine', true)`,
      [CARD],
    );
    await pool.query(
      `WITH old AS (
         UPDATE tax_rules SET valid_during = daterange(lower(valid_during), '2027-02-01')
          WHERE component = 'tcs' RETURNING *)
       INSERT INTO tax_rules (jurisdiction_level, jurisdiction_code, component, price_min_paise,
                              formula, rate_bps, valid_during, source_reference, replaces_id)
       SELECT jurisdiction_level, jurisdiction_code, component, price_min_paise, formula, 200,
              daterange('2027-02-01', NULL), source_reference, id FROM old`,
    );
    await pool.query(
      `UPDATE tax_rules SET issuing_authority = 'Mine', reviewed_by = 'user_admin', reviewed_at = now()
        WHERE component = 'hypothecation'`,
    );
    await migrate(pool);
    expect(await sources("smart_card")).toEqual([expect.stringContaining("rule 81"), CARD]);
    expect((await sources("tcs"))[1]).toBe("Income-tax Act, section 206C(1F)");
    expect((await sources("hypothecation")).join()).toContain("indicative");
  });

  it("keeps an insurance range that an admin entered", async () => {
    await pool.query("UPDATE insurance_bands SET withdrawn_at = now()");
    await pool.query(
      `INSERT INTO insurance_bands (state_code, low_bps, high_bps, valid_during, source)
       VALUES ('TG', 400, 500, daterange('2026-01-01', NULL), 'Mine')`,
    );
    await migrate(pool);
    const live = await pool.query("SELECT source FROM insurance_bands WHERE withdrawn_at IS NULL");
    expect(live.rows).toEqual([{ source: "Mine" }]);
  });
});
