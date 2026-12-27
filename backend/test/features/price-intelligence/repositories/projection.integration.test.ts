/** Whose, where and until when a figure counts, and what happens when two things come together. */
import { Pool, type PoolClient } from "pg";
import { beforeEach, describe, expect, it } from "vitest";
import {
  PostgresMarketReader,
  PostgresObservationRepository,
} from "../../../../src/features/price-intelligence/index.js";
import {
  PostgresPurchaseReportRepository,
  purchaseMarketSource,
} from "../../../../src/features/purchase-reports/index.js";
import { offerMarketSource } from "../../../../src/features/showrooms/index.js";
import { approvedDealer } from "../../../../src/testing/dealer-setup.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

const LAKH = 1_00_000_00;
const CAR = "thar-lx-4wd-at";
const CITY = "TG-Hyderabad";
const SHOWROOMS = [
  ...["sri-venkateshwara", "deccan-auto", "metro-motors", "kukatpally-auto", "city-motors"],
] as const;
const TODAY = inDays(0);
const MONTH = { city: CITY, variantId: CAR, month: TODAY.slice(0, 7) };

const pools: Pool[] = [];
const OURS = `SELECT 1 FROM pg_stat_activity
               WHERE datname = current_database() AND application_name IN ('market-test', 'sweep')`;
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  api = await createIntegrationApp();
  return async () => {
    await Promise.all(pools.splice(0).map((pool) => pool.end()));
    // The server is a moment behind; dropping the database would cut off whoever is still closing.
    await expect.poll(async () => (await api.pool.query(OURS)).rowCount).toBe(0);
    await api.close();
  };
});

const connect = (name = "market-test") => {
  const pool = new Pool({ connectionString: api.url, max: 4, application_name: name });
  pools.push(pool);
  return pool;
};
const market = (pool: Pool) =>
  new PostgresObservationRepository(
    pool,
    { showroom_offer: offerMarketSource, purchase_report: purchaseMarketSource },
    1_500,
  );

/** An approved purchase as it is stored, and taken into the figures. */
async function bought(
  showroomId: string,
  lakh: number,
  { buyer = "user_buyer", on = TODAY }: { buyer?: string; on?: string } = {},
): Promise<string> {
  const paid = Math.round(lakh * LAKH);
  const lines = JSON.stringify([{ code: "ex_showroom", amountPaise: paid }]);
  const { rows } = await api.pool.query<{ id: string }>(
    `WITH q AS (
       INSERT INTO saved_quotes (user_id, idempotency_key, name, variant_id)
       VALUES ($1, gen_random_uuid()::text, 'Quote', $2) RETURNING id
     ), v AS (
       INSERT INTO saved_quote_versions
         (quote_id, version, user_id, input_hash, pincode, owner_type, payment_mode, quoted_on,
          lines, discounts, payable_paise, complete, audit)
       SELECT id, 1, $1, 'x', '500084', 'individual', 'cash', $6::date - 3, $4, '[]', $5, true, '{}'
         FROM q RETURNING quote_id
     )
     INSERT INTO purchase_reports
       (user_id, idempotency_key, input_hash, saved_quote_id, saved_version, showroom_id, variant_id,
        pincode, owner_type, payment_mode, lines, discounts, paid_paise, bought_on, evidence_ref,
        invoice_key, quote_confirmed, status, reviewed_by, reviewed_at)
     SELECT $1, gen_random_uuid()::text, 'x', quote_id, 1, $3, $2, '500084', 'individual', 'cash', $4,
            '[]', $5, $6, 'an invoice', upper(replace(gen_random_uuid()::text, '-', '')), true,
            'approved', 'user_admin', now()
       FROM v RETURNING id`,
    [buyer, CAR, showroomId, lines, paid, on],
  );
  const id = rows[0]?.id ?? "";
  await take(id);
  return id;
}
/** The event of its approval, as another process handles it. */
const take = async (sourceId: string) => {
  const repository = market(api.pool);
  const seen = await repository.read({ sourceType: "purchase_report", sourceId });
  return seen && repository.record(seen, true, null);
};
const boughtAtAll = async (lakhs = [10, 10.2, 10.4, 10.6, 10.8]) => {
  const ids: string[] = [];
  for (const [n, lakh] of lakhs.entries()) ids.push(await bought(SHOWROOMS[n] ?? "", lakh));
  return ids;
};
const paidNow = async (city = CITY) => {
  const path = `/v1/market/trends?city=${city}&variantId=${CAR}&metric=paid`;
  const response = await api.app.inject({ method: "GET", url: path });
  expect(response.headers["cache-control"]).toBe("no-store");
  const { periods } = response.json<{
    periods: { valuePaise: number | null; dealers: number }[];
  }>();
  return periods.at(-1);
};
const withdraw = (id: string) =>
  api.call("user-token", "POST", `/v1/purchase-reports/${id}/withdraw`);
const flags = async () =>
  (
    await api.pool.query<{ source_id: string; value_paise: number | null }>(
      "SELECT source_id, value_paise FROM market_reviews ORDER BY created_at, id",
    )
  ).rows;

describe("taking a purchase back", () => {
  it("empties the figure in the same step, with nobody delivering events", async () => {
    const ids = await boughtAtAll();
    await api.outbox.stop();
    expect(await paidNow()).toMatchObject({ valuePaise: Math.round(10.4 * LAKH), dealers: 5 });
    expect((await withdraw(ids[0] ?? "")).status).toBe(204);
    expect(await paidNow()).toMatchObject({ valuePaise: null, dealers: null });
    // Its event, whenever it comes, changes nothing any more.
    expect(await take(ids[0] ?? "")).toBe("unchanged");
  });

  it("so does closing the account, for every purchase at once", async () => {
    await boughtAtAll();
    await api.outbox.stop();
    expect((await api.call("user-token", "DELETE", "/v1/me")).status).toBe(200);
    expect(await paidNow()).toMatchObject({ valuePaise: null, dealers: null });
    const { rows } = await api.pool.query(
      "SELECT 1 FROM market_observations WHERE payable_paise IS NOT NULL",
    );
    expect(rows).toEqual([]);
  });

  it("takes the amount off its flag, which nobody can decide on any more", async () => {
    const ids = await boughtAtAll([10, 10.2, 10.4, 10.6, 14]);
    expect(await flags()).toMatchObject([{ source_id: ids[4], value_paise: 14 * LAKH }]);
    const list = () =>
      api.call<{ data: { id: string; version: number }[] }>(
        ...(["reviewer-token", "GET", "/v1/admin/market/reviews"] as const),
      );
    const [flag] = (await list()).body.data;
    await withdraw(ids[4] ?? "");
    expect(await flags()).toMatchObject([{ source_id: ids[4], value_paise: null }]);
    expect((await list()).body.data).toEqual([]);
    const late = await api.call(
      ...([
        "reviewer-token",
        "POST",
        `/v1/admin/market/reviews/${flag?.id ?? ""}/decision`,
      ] as const),
      { expectedVersion: (flag?.version ?? 0) + 1, decision: "keep", reason: "it is right" },
    );
    expect(late.status).toBe(404);
  });

  it("while the daily look has it in hand: no flag is left behind", async () => {
    // The first came in before there was anything to compare it with.
    const [odd = ""] = await boughtAtAll([14, 10, 10.2, 10.4, 10.6]);
    expect(await flags()).toEqual([]);
    const buyer: PoolClient = await api.pool.connect();
    await buyer.query("BEGIN");
    const hold = `SELECT pg_advisory_xact_lock(
                    hashtextextended('market-source:purchase_report:' || $1, 0))`;
    await buyer.query(hold, [odd]);
    const sweep = market(connect("sweep")).flagUnusual(MONTH);
    const waiting = `SELECT 1 FROM pg_stat_activity WHERE application_name = 'sweep'
                        AND datname = current_database() AND wait_event_type = 'Lock'`;
    await expect.poll(async () => (await api.pool.query(waiting)).rowCount).toBe(1);
    await buyer.query(
      `UPDATE purchase_reports SET withdrawn_at = now(), evidence_ref = NULL, invoice_key = NULL,
                                   version = version + 1 WHERE id = $1`,
      [odd],
    );
    await market(api.pool).forgetPurchases(buyer, [odd]);
    await buyer.query("COMMIT");
    buyer.release();
    expect(await sweep).toBe(0);
    expect(await flags()).toEqual([]);
  });

  it("the daily look flags it when nothing happens meanwhile", async () => {
    const [odd = ""] = await boughtAtAll([14, 10, 10.2, 10.4, 10.6]);
    expect(await market(api.pool).flagUnusual(MONTH)).toBe(1);
    expect(await flags()).toMatchObject([{ source_id: odd }]);
    expect(await market(api.pool).flagUnusual(MONTH)).toBe(0);
  });

  it("everything at once, from two processes: no deadlock, and nothing is left", async () => {
    const ids = await boughtAtAll();
    ids.push(...(await boughtAtAll([11, 11.1, 11.2, 11.3, 14])));
    await api.outbox.stop();
    const processes = [connect(), connect()] as const;
    const reports = new PostgresPurchaseReportRepository(processes[0], true, (client, gone) =>
      market(processes[0]).forgetPurchases(client, gone),
    );
    const other = market(processes[1]);
    await Promise.all([
      ...ids.map((id) => reports.withdraw("user_buyer", id)),
      ...[...ids].reverse().map(async (sourceId) => {
        const seen = await other.read({ sourceType: "purchase_report", sourceId });
        return seen && other.record(seen, true, null);
      }),
      other.flagUnusual(MONTH),
      other.rebuild(MONTH),
      ...SHOWROOMS.map((id) => other.linkShowroom(id)),
      other.relocate("TG-09"),
    ]);
    expect(await paidNow()).toMatchObject({ valuePaise: null });
    const left = await api.pool.query(
      `SELECT 1 FROM market_observations WHERE payable_paise IS NOT NULL
       UNION ALL SELECT 1 FROM market_reviews WHERE value_paise IS NOT NULL`,
    );
    expect(left.rowCount).toBe(0);
  });
});

describe("whose showroom it was", () => {
  const owners = async () => {
    const { rows } = await api.pool.query<{ dealer_id: string | null; dealer_certain: boolean }>(
      "SELECT dealer_id, dealer_certain FROM market_observations WHERE is_current ORDER BY observed_on",
    );
    return rows;
  };
  const rated = () => new PostgresMarketReader(api.pool).purchasesSince(CITY, inDays(-365));

  it("two showrooms turn out to be one dealer's: five become four, and the figure goes", async () => {
    await boughtAtAll();
    expect(await paidNow()).toMatchObject({ dealers: 5 });
    await approvedDealer(api, "editor-token", ["deccan-auto", "metro-motors"]);
    await api.outbox.idle();
    expect(await paidNow()).toMatchObject({ valuePaise: null, dealers: null });
  });

  it("a new dealer takes over neither the bills nor the figures of the one before", async () => {
    const first = await approvedDealer(api, "editor-token", ["deccan-auto"]);
    await api.outbox.idle();
    await bought("deccan-auto", 10);
    const ended = await api.call(
      ...([
        "admin-token",
        "POST",
        `/v1/admin/dealer-branches/${first.branches[0] ?? ""}/decision`,
      ] as const),
      { decision: "rejected", version: 2, reason: "They sold the showroom" },
    );
    expect(ended.status, JSON.stringify(ended.body)).toBe(204);
    const second = await approvedDealer(api, "support-token", ["deccan-auto"]);
    await api.outbox.idle();
    await bought("deccan-auto", 11);
    expect((await owners()).map((one) => one.dealer_id).sort()).toEqual(
      [first.dealerId, second.dealerId].sort(),
    );
    expect((await rated()).map((row) => row.dealer).sort()).toEqual(
      [first.dealerId, second.dealerId].sort(),
    );

    // The first one leaves altogether: their purchase still counts, but nobody is rated by it.
    await api.call("editor-token", "DELETE", "/v1/me");
    expect((await owners())[0]).toMatchObject({ dealer_certain: true });
    expect((await rated()).map((row) => row.dealer)).toEqual([second.dealerId]);
  });

  it("what was bought before a dealer had the showroom isn't held against them", async () => {
    await bought("deccan-auto", 10, { on: inDays(-40) });
    expect((await rated()).map((row) => row.dealerName)).toEqual(["Deccan Auto"]);
    const { dealerId } = await approvedDealer(api, "editor-token", ["deccan-auto"]);
    await api.outbox.idle();
    expect(await owners()).toEqual([{ dealer_id: dealerId, dealer_certain: false }]);
    expect(await rated()).toEqual([]);
  });

  it("the daily comparison finds a dealer that no event told of", async () => {
    await boughtAtAll();
    await api.outbox.stop();
    await approvedDealer(api, "editor-token", ["deccan-auto", "metro-motors"]);
    expect(await paidNow()).toMatchObject({ dealers: 5 });
    await api.reconcileMarket();
    expect(await paidNow()).toMatchObject({ valuePaise: null });
  });
});

describe("where it was", () => {
  it("an RTO that gets another city takes its figures along", async () => {
    await boughtAtAll();
    const { rows } = await api.pool.query<{ code: string }>(
      "SELECT DISTINCT rto_code AS code FROM market_observations",
    );
    for (const { code } of rows) {
      const changed = await api.call("admin-token", "PUT", `/v1/admin/rtos/${code}`, {
        ...{ name: "An office", district: "Ranga Reddy", city: "Cyberabad" },
      });
      expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    }
    api.outbox.wake();
    await api.outbox.idle();
    expect(await paidNow()).toMatchObject({ valuePaise: null });
    expect(await paidNow("TG-Cyberabad")).toMatchObject({ dealers: 5 });
  });

  it("a showroom that moves leaves its past where it was", async () => {
    const ids = await boughtAtAll();
    await api.pool.query(
      "INSERT INTO rtos (code, state_code, name, district) VALUES ('TG-99', 'TG', 'Far', 'Far')",
    );
    await api.pool.query(
      `INSERT INTO pincodes (pincode, rto_code, locality) VALUES ('509999', 'TG-99', 'Far away')`,
    );
    await api.pool.query("UPDATE showrooms SET pincode = '509999' WHERE id = 'sri-venkateshwara'");
    expect(await take(ids[0] ?? "")).toBe("unchanged");
    expect(await paidNow()).toMatchObject({ dealers: 5 });
  });
});

it("one that is still busy isn't taken over, one that went silent is", async () => {
  const repository = market(api.pool);
  const run = await repository.startReconciliation();
  await api.pool.query("UPDATE market_reconciliations SET started_at = now() - interval '5 hours'");
  await repository.stillReconciling(run ?? 0);
  expect(await repository.startReconciliation()).toBeNull();
  await api.pool.query("UPDATE market_reconciliations SET seen_at = now() - interval '2 hours'");
  expect(await repository.startReconciliation()).not.toBeNull();
});
