/** 0026: purchases approved before anybody read the date on their invoice are checked again. */
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  MarketIngestionService,
  PostgresObservationRepository,
} from "../../../src/features/price-intelligence/index.js";
import { purchaseMarketSource } from "../../../src/features/purchase-reports/index.js";
import { offerMarketSource } from "../../../src/features/showrooms/index.js";
import { migrate, MIGRATIONS_DIR } from "../../../src/shared/database/migrator.js";
import { createEmptyDatabase } from "../../../src/shared/testing/database.js";

it("an approved purchase waits for a reviewer again, counts for nothing meanwhile, and loses nothing", async ({
  onTestFinished,
}) => {
  const { pool, drop } = await createEmptyDatabase();
  onTestFinished(() => drop());
  const earlier = await mkdtemp(join(tmpdir(), "migrations-"));
  onTestFinished(() => rm(earlier, { recursive: true }));
  for (const file of (await readdir(MIGRATIONS_DIR)).filter((name) => name < "0026")) {
    await cp(join(MIGRATIONS_DIR, file), join(earlier, file));
  }
  await migrate(pool, earlier);

  await pool.query(`
    INSERT INTO rtos (code, state_code, name, district) VALUES ('TG-07', 'TG', 'Test', 'Test')
      ON CONFLICT DO NOTHING;
    INSERT INTO pincodes (pincode, locality, rto_code) VALUES ('500084', 'Test', 'TG-07');
    INSERT INTO brands (name) VALUES ('Test');
    INSERT INTO models (brand_id, name) SELECT id, 'Test' FROM brands WHERE name = 'Test';
    INSERT INTO showrooms (id, brand_id, name, address, area, pincode, latitude, longitude, phone)
      SELECT 'one', id, 'One', 'Some road 1', 'Area', '500084', 17.4, 78.4, '+914012345678'
        FROM brands WHERE name = 'Test';`);
  await pool.query(
    "INSERT INTO variants (id, model_id, name, fuel, transmission) SELECT 'car', id, 'Car', 'petrol', 'manual' FROM models",
  );
  const report = async (key: string, status: string, withdrawn = false) => {
    const { rows } = await pool.query<{ id: string }>(
      `WITH q AS (
         INSERT INTO saved_quotes (user_id, idempotency_key, name, variant_id)
         VALUES ('buyer', 'purchase-' || $1, 'Quote', 'car') RETURNING id
       ), v AS (
         INSERT INTO saved_quote_versions
           (quote_id, version, user_id, input_hash, pincode, owner_type, payment_mode, quoted_on,
            lines, discounts, payable_paise, complete, audit)
         SELECT id, 1, 'buyer', 'x', '500084', 'individual', 'cash', '2026-03-01', '[]', '[]', 5, true,
                '{}' FROM q RETURNING quote_id
       )
       INSERT INTO purchase_reports
         (user_id, idempotency_key, input_hash, saved_quote_id, saved_version, showroom_id, variant_id,
          pincode, owner_type, payment_mode, lines, discounts, paid_paise, bought_on, evidence_ref,
          invoice_key, status, reviewed_by, reviewed_at, withdrawn_at)
       SELECT 'buyer', 'purchase-' || $1, 'x', quote_id, 1, 'one', 'car', '500084', 'individual', 'cash',
              '[{"code": "ex_showroom", "amountPaise": 5}]', '[]', 5, $5::date, 'an invoice',
              CASE WHEN $2 = 'approved' AND NOT $3 THEN 'INV1001' END, $2::purchase_report_status,
              CASE WHEN $2 <> 'received' THEN 'admin' END, CASE WHEN $2 <> 'received' THEN now() END,
              CASE WHEN $3 THEN now() END
         FROM v WHERE $4 RETURNING id`,
      [key, status, withdrawn, true, key === "april" ? "2026-04-01" : "2026-03-31"],
    );
    return rows[0]?.id ?? "";
  };
  // One invoice, twice: the buyers' dates are a day, and a financial year, apart.
  const twice = [await report("march", "approved"), await report("april", "approved")];
  const kept = [await report("waiting", "received"), await report("back", "approved", true)];
  await pool.query(
    `INSERT INTO market_observations
       (source_type, source_id, source_version, quality, rto_code, city, showroom_id, variant_id,
        owner_type, payment_mode, observed_on, payable_paise)
     SELECT 'purchase_report', id::text, 1, 'eligible', 'TG-07', 'TG-Test', 'one', 'car', 'individual',
            'cash', bought_on, 5 FROM purchase_reports WHERE id = ANY ($1::uuid[])`,
    [twice],
  );

  await migrate(pool);

  const after = async (ids: string[]) =>
    (
      await pool.query<object>(
        `SELECT status::text, invoice_key, reviewed_at IS NULL AS open, evidence_ref, version
           FROM purchase_reports WHERE id = ANY ($1::uuid[]) ORDER BY created_at, id`,
        [ids],
      )
    ).rows;
  const again = { status: "received", invoice_key: null, open: true, evidence_ref: "an invoice" };
  expect(await after(twice)).toEqual([
    { ...again, version: 2 },
    { ...again, version: 2 },
  ]);
  expect(await after(kept)).toMatchObject([{ version: 1 }, { status: "approved", version: 1 }]);
  const stale = await pool.query("SELECT 1 FROM market_observations WHERE is_stale");
  expect(stale.rowCount).toBe(2);
  const told = await pool.query<{ id: string; version: number }>(
    `SELECT payload->>'sourceId' AS id, (payload->>'version')::int AS version FROM outbox_events
      WHERE kind = 'market.source_changed'`,
  );
  expect(told.rows.map((row) => row.id).sort()).toEqual([...twice].sort());
  expect(told.rows.every((row) => row.version === 2)).toBe(true);
  // Even if that event is lost, the daily comparison brings the figures up to date.
  await pool.query("UPDATE outbox_events SET delivered_at = now()");
  const ingestion = new MarketIngestionService(
    new PostgresObservationRepository(
      pool,
      { showroom_offer: offerMarketSource, purchase_report: purchaseMarketSource },
      1_500,
    ),
    () => Promise.resolve(true),
  );
  expect(await ingestion.reconcile()).toMatchObject({ missed: expect.any(Number) as number });
  const left = await pool.query<{ quality: string }>(
    `SELECT is_stale, quality, source_version AS version FROM market_observations
      WHERE is_current AND source_id = ANY ($1)`,
    [twice],
  );
  expect(left.rows).toEqual([
    { is_stale: false, quality: "unreviewed", version: 2 },
    { is_stale: false, quality: "unreviewed", version: 2 },
  ]);
  const log = await pool.query("SELECT 1 FROM admin_activity WHERE action LIKE '%check_again'");
  expect(log.rowCount).toBe(2);
});
