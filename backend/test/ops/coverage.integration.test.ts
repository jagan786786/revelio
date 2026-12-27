/** FQ-G03: the pilot's own files, priced for everybody; and what is missing is said, not guessed. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Pool } from "pg";
import { beforeEach, describe, expect, it } from "vitest";
import { coverage, inWords, isReady } from "../../src/ops/coverage.js";
import { createEmptyDatabase } from "../../src/shared/testing/database.js";
import { migrate } from "../../src/shared/database/migrator.js";

const DAY = "2026-12-24";
let pool: Pool;
/** The lines of a file of the pilot, by column. */
async function pilot(file: string): Promise<Record<string, string>[]> {
  const path = join(import.meta.dirname, "../../data/pilot-hyderabad", file);
  const [head = "", ...lines] = (await readFile(path, "utf8")).trim().split(/\r?\n/);
  const cells = (line: string) =>
    [...line.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g)].map(([, quoted, plain]) => quoted ?? plain);
  const names = cells(head);
  return lines.map((line) =>
    Object.fromEntries(cells(line).map((cell, n) => [names[n] ?? "", cell ?? ""])),
  );
}

beforeEach(async ({ onTestFinished }) => {
  const database = await createEmptyDatabase();
  onTestFinished(() => database.drop());
  pool = database.pool;
  await migrate(pool);
  await pool.query(
    `INSERT INTO rtos (code, state_code, name, district)
     SELECT 'TG-' || n, 'TG', 'Office ' || n, 'Hyderabad'
       FROM unnest(ARRAY['07', '08', '09', '10', '11', '12', '13', '14']) AS n ON CONFLICT DO NOTHING`,
  );
  for (const { pincode, rto, locality } of await pilot("pincodes.csv")) {
    await pool.query("INSERT INTO pincodes (pincode, locality, rto_code) VALUES ($1, $2, $3)", [
      ...[pincode, locality, rto],
    ]);
  }
  for (const { car_id, brand, model, variant, fuel, gearbox } of await pilot("cars.csv")) {
    await pool.query("INSERT INTO brands (name) VALUES ($1) ON CONFLICT DO NOTHING", [brand]);
    await pool.query(
      "INSERT INTO models (brand_id, name) SELECT id, $2 FROM brands WHERE name = $1 ON CONFLICT DO NOTHING",
      [brand, model],
    );
    await pool.query(
      `INSERT INTO variants (id, model_id, name, fuel, transmission)
       SELECT $1, m.id, $4, $5::fuel_type, $6::transmission_type
         FROM models m JOIN brands b ON b.id = m.brand_id WHERE b.name = $2 AND m.name = $3`,
      [car_id, brand, model, variant, fuel, gearbox],
    );
  }
  for (const { car_id, state, ex_showroom, starts_on, source } of await pilot("prices.csv")) {
    await pool.query(
      `INSERT INTO ex_showroom_prices (variant_id, state_code, amount_paise, valid_during, source, created_by)
       VALUES ($1, $2, $3, daterange($4::date, NULL), $5, 'user_admin')`,
      [car_id, state, Number(ex_showroom) * 100, starts_on, source],
    );
  }
});

describe("the pilot in Hyderabad", () => {
  it("has a price for every car, office, buyer and payment, also after the next rule changes", async () => {
    const report = await coverage(pool, DAY);
    expect(report.gaps).toEqual([]);
    // 13 cars, 2 kinds of payment, 3 kinds of buyer, in each office, on each of the days.
    const offices = new Set((await pilot("pincodes.csv")).map((row) => row["rto"])).size;
    expect(report.combinations).toBe(13 * 6 * offices * report.days.length);
    // The end of the road tax waiver for electric cars is one of the days, and is announced.
    expect(report.days).toContain("2027-01-01");
    expect(report.ending).toContainEqual({
      ...{ lastDay: "2026-12-31", what: expect.stringContaining("electric") as string },
    });
    // Nobody has compared the rules with the official text yet: a person has to.
    expect(report.uncheckedRules.length).toBeGreaterThan(0);
    expect(isReady(report)).toBe(false);
    expect(inWords(report)).toContain("NOT READY");
  });

  it("is ready once each rule was checked", async () => {
    await pool.query(
      `UPDATE tax_rules SET reviewed_at = now(), reviewed_by = 'user_admin',
                            issuing_authority = coalesce(issuing_authority, 'Transport Department')`,
    );
    expect(isReady(await coverage(pool, DAY))).toBe(true);

    // The next version of a rule, from February on, is one more that somebody has to check.
    const { rows } = await pool.query<{ id: number }>(
      `UPDATE tax_rules SET valid_during = daterange(lower(valid_during), '2027-02-01')
        WHERE id = (SELECT min(id) FROM tax_rules
                     WHERE component = 'registration' AND upper_inf(valid_during))
        RETURNING id`,
    );
    await pool.query(
      `INSERT INTO tax_rules (jurisdiction_level, jurisdiction_code, component, price_min_paise,
                              price_max_paise, fuels, owner_type, payment_mode, formula, rate_bps,
                              amount_paise, priority, valid_during, source_reference)
       SELECT jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise, fuels,
              owner_type, payment_mode, formula, rate_bps, amount_paise, priority,
              daterange('2027-02-01', NULL), 'a new order'
         FROM tax_rules WHERE id = $1`,
      [rows[0]?.id],
    );
    const later = await coverage(pool, DAY);
    expect(later.gaps).toEqual([]);
    expect(later.uncheckedRules).toMatchObject([{ source: "a new order", from: "2027-02-01" }]);
    expect(isReady(later)).toBe(false);
  });

  it("names what has no price, for whom and from when", async () => {
    // A car without a price, and a price that ends without a next one.
    await pool.query(
      `INSERT INTO variants (id, model_id, name, fuel, transmission)
       SELECT 'no-price', id, 'New', 'petrol', 'manual' FROM models LIMIT 1`,
    );
    await pool.query(
      `UPDATE ex_showroom_prices SET valid_during = daterange(lower(valid_during), '2027-01-10')
        WHERE variant_id = 'creta-e-petrol'`,
    );
    const report = await coverage(pool, DAY);
    const about = (car: string) => report.gaps.filter((gap) => gap.variantId === car);
    expect(new Set(report.gaps.map((gap) => gap.variantId))).toEqual(
      new Set(["no-price", "creta-e-petrol"]),
    );
    expect(about("no-price").every((gap) => gap.buyers === 6)).toBe(true);
    expect(new Set(about("creta-e-petrol").map((gap) => gap.day))).toEqual(new Set(["2027-01-10"]));
    expect(isReady(report)).toBe(false);
    expect(inWords(report)).toContain("creta-e-petrol");
  });

  it("looks at the ninetieth day too, and not at the day after", async () => {
    const endsOn = async (day: string) => {
      await pool.query(
        `UPDATE ex_showroom_prices SET valid_during = daterange(lower(valid_during), $1::date)
          WHERE variant_id = 'creta-e-petrol'`,
        [day],
      );
      return (await coverage(pool, DAY)).gaps.map((gap) => gap.day);
    };
    // 24 December and 90 days: 24 March.
    expect(new Set(await endsOn("2027-03-24"))).toEqual(new Set(["2027-03-24"]));
    expect(await endsOn("2027-03-25")).toEqual([]);
  });
});
