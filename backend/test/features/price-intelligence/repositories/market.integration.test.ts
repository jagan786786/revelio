/** Market figures on real Postgres, wired as in production: quote → review → event → month. */
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { beforeEach, describe, expect, it } from "vitest";
import {
  MarketIngestionService,
  PostgresObservationRepository,
} from "../../../../src/features/price-intelligence/index.js";
import { purchaseMarketSource } from "../../../../src/features/purchase-reports/index.js";
import { offerMarketSource } from "../../../../src/features/showrooms/index.js";
import { quoteForBuyerKind } from "../../../../src/features/showrooms/testing/quote-body.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

const LAKH = 1_00_000_00;
const SHOWROOMS = [
  ...["sri-venkateshwara", "deccan-auto", "metro-motors", "kukatpally-auto", "city-motors"],
] as const;
const FIVE = [10, 10.2, 10.4, 10.6, 14];
const THIS_MONTH = inDays(0).slice(0, 7);

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

/** A complete quote that comes to exactly this much. */
const body = (showroomId: string, lakh: number, over: object = {}) => {
  const { charges, ...quote } = quoteForBuyerKind("individual");
  const others = charges.slice(1).reduce((sum, charge) => sum + charge.amountPaise, 0);
  const car = { code: "ex_showroom", amountPaise: Math.round(lakh * LAKH) - others };
  return {
    ...quote,
    showroomId,
    charges: [car, ...charges.slice(1)],
    confirmUnusual: true,
    ...over,
  };
};
const publish = async (showroomId: string, lakh: number, over?: object): Promise<number> => {
  const path = "/v1/admin/showroom-offers";
  const saved = await api.call<{ id: number }>(
    ...(["admin-token", "POST", path, body(showroomId, lakh, over)] as const),
  );
  expect(saved.status, JSON.stringify(saved.body)).toBe(201);
  return saved.body.id;
};
const quoteAll = async (lakhs: readonly number[], over?: object): Promise<number[]> => {
  const ids: number[] = [];
  for (const [n, lakh] of lakhs.entries()) {
    const id = await publish(SHOWROOMS[n] ?? "", lakh, over);
    await api.approve(id);
    ids.push(id);
  }
  await api.outbox.idle();
  return ids;
};
type Period = {
  month: string;
  coverage: string;
  valuePaise?: number | null;
  days?: number | null;
  observations: number | null;
  dealers: number | null;
};
const trend = async (metric = "payable", over = "") => {
  const path = `/v1/market/trends?city=TG-Hyderabad&variantId=thar-lx-4wd-at&metric=${metric}${over}`;
  const found = await api.call<{ asOf: string | null; periods: Period[] }>("", "GET", path);
  expect(found.status, JSON.stringify(found.body)).toBe(200);
  return found.body;
};
const now = async (metric?: string, over?: string) => (await trend(metric, over)).periods.at(-1);
const HIDDEN = {
  ...{ month: THIS_MONTH, inProgress: true, coverage: "insufficient", valuePaise: null },
  ...{ observations: null, dealers: null },
};
/** Withdrawing and correcting wait for the next look at the stored events; this is it. */
const delivered = async () => {
  api.outbox.wake();
  await api.outbox.idle();
};
const withdraw = (id: number) =>
  api.call("admin-token", "POST", `/v1/admin/showroom-offers/${String(id)}/withdraw`, {
    reason: "wrong paper",
  });

describe("the monthly median", () => {
  it("₹10.4 lakh from five showrooms; the same event again adds nothing; gone when one is withdrawn", async () => {
    const ids = await quoteAll(FIVE);
    expect(await now()).toMatchObject({
      ...{
        coverage: "published",
        valuePaise: Math.round(10.4 * LAKH),
        observations: 5,
        dealers: 5,
      },
    });
    const { periods, asOf } = await trend();
    expect(periods).toHaveLength(12);
    expect(periods[0]).toMatchObject({ coverage: "insufficient", valuePaise: null });
    expect(asOf).not.toBeNull();

    await api.pool.query(
      `UPDATE outbox_events SET delivered_at = NULL, next_attempt_at = now()
        WHERE kind = 'market.source_changed'`,
    );
    api.outbox.wake();
    await api.outbox.idle();
    expect(await now()).toMatchObject({ observations: 5 });

    expect((await withdraw(ids[2] ?? 0)).status).toBe(200);
    await delivered();
    expect(await now()).toEqual(HIDDEN);
    expect((await trend()).asOf).toBeNull();
  });

  it("waits for the review, and leaves out what a buyer of another kind was quoted", async () => {
    await quoteAll(FIVE.slice(0, 4));
    await publish("city-motors", 14);
    await api.outbox.idle();
    expect(await now()).toEqual(HIDDEN);
    const second = await publish("city-motors", 14, { ownerType: "individual_additional" });
    await api.approve(second);
    await api.outbox.idle();
    expect(await now()).toEqual(HIDDEN);
    expect(await now("payable", "&ownerType=individual_additional")).toEqual(HIDDEN);
  });

  it("a correction moves a quote to its own month, once", async () => {
    const ids = await quoteAll(FIVE);
    const { charges, source } = body("city-motors", 14);
    const lastMonth = inDays(-35);
    const path = `/v1/admin/showroom-offers/${String(ids[4])}/correct`;
    const fixed = await api.call<{ id: number }>("admin-token", "POST", path, {
      ...{ charges, source, collectedOn: lastMonth, reason: "wrong day", confirmUnusual: true },
    });
    expect(fixed.status, JSON.stringify(fixed.body)).toBe(201);
    await delivered();
    expect(await now()).toEqual(HIDDEN);
    await api.approve(fixed.body.id);
    await api.outbox.idle();
    const { rows } = await api.pool.query(
      `SELECT to_char(month, 'YYYY-MM') AS month, sample_size FROM market_monthly
        WHERE metric = 'payable' AND sample_size > 0 ORDER BY month`,
    );
    expect(rows).toEqual([
      { month: lastMonth.slice(0, 7), sample_size: 1 },
      { month: THIS_MONTH, sample_size: 4 },
    ]);
  });
});

it("discounts are the cash everybody gets; waiting days and cover come from the same quotes", async () => {
  const cash = { kind: "cash_discount", description: "Year end", valuePaise: 15_000_00 };
  const exchange = {
    ...{ kind: "exchange_bonus", description: "Exchange", valuePaise: 30_000_00 },
    conditions: "with an old car",
  };
  const insurance = { cover: "comprehensive", years: 1, addOns: ["zero_depreciation"] };
  await quoteAll(FIVE, { benefits: [cash, exchange], waitingDays: 21, insurance });
  expect(await now("discount")).toMatchObject({ valuePaise: 15_000_00, observations: 5 });
  expect(await now("waiting_days")).toMatchObject({ days: 21, observations: 5 });
  const premiums = await api.call(
    ...(["", "GET", "/v1/market/insurance?city=TG-Hyderabad&variantId=thar-lx-4wd-at"] as const),
  );
  expect(premiums.body).toMatchObject({
    missingDetails: false,
    groups: [{ ...insurance, lowPaise: 42_000_00, highPaise: 42_000_00, observations: 5 }],
  });
  const cities = await api.call<{ data: object[] }>("", "GET", "/v1/market/cities");
  expect(cities.body.data).toContainEqual({
    ...{ id: "TG-Hyderabad", name: "Hyderabad", stateName: "Telangana" },
  });
});

describe("keeping in step", () => {
  /** The ingestion as another process has it: its own pool, and every quote complete. */
  const process = (pool: Pool) =>
    new MarketIngestionService(
      new PostgresObservationRepository(
        pool,
        { showroom_offer: offerMarketSource, purchase_report: purchaseMarketSource },
        1_500,
      ),
      () => Promise.resolve(true),
    );

  it("five events at once in two processes: every quote is in the figure", async () => {
    await api.outbox.stop(); // so that only these two take them
    const ids: number[] = [];
    for (const [n, lakh] of FIVE.entries()) ids.push(await publish(SHOWROOMS[n] ?? "", lakh));
    for (const id of ids) await api.approve(id);
    const pools = [1, 2].map(() => new Pool({ connectionString: api.url, max: 5 }));
    await Promise.all(
      ids.flatMap((id) => {
        const event = { eventId: randomUUID(), sourceType: "showroom_offer", sourceId: String(id) };
        return pools.map((pool) => process(pool).sourceChanged(event as never));
      }),
    );
    await Promise.all(pools.map((pool) => pool.end()));
    expect(await now()).toMatchObject({ valuePaise: Math.round(10.4 * LAKH), observations: 5 });
    const receipts = await api.pool.query("SELECT 1 FROM market_event_receipts");
    expect(receipts.rowCount).toBe(5);
  });

  it("the daily comparison finds a lost event and a wrong month, and runs once", async () => {
    // The quotes of the seed, which no event was ever stored for, in a month of their own.
    await api.pool.query("UPDATE showroom_offers SET collected_on = '2026-01-15'");
    await quoteAll(FIVE.slice(0, 4));
    const last = await publish("city-motors", 14);
    await api.approve(last);
    await api.outbox.idle();
    await api.pool.query("DELETE FROM market_observations WHERE source_id = $1", [String(last)]);
    await api.pool.query("UPDATE market_monthly SET median_value = 1 WHERE metric = 'payable'");

    const found = await api.reconcileMarket();
    expect(found?.missed).toBeGreaterThan(1);
    expect(await now()).toMatchObject({ valuePaise: Math.round(10.4 * LAKH), observations: 5 });
    expect(await api.reconcileMarket()).toBeNull();

    await api.pool.query(
      "UPDATE market_reconciliations SET finished_at = now() - interval '1 day'",
    );
    expect(await api.reconcileMarket()).toEqual({ missed: 0, drifted: 0 });
  });
});

describe("a price far from the others", () => {
  type Review = { id: string; version: number; status: string; valuePaise: number };
  const reviews = async (token = "admin-token") =>
    (await api.call<{ data: Review[] }>(token, "GET", "/v1/admin/market/reviews")).body.data;
  const decide = (token: string, { id, version }: Review, decision: string) =>
    api.call(token, "POST", `/v1/admin/market/reviews/${id}/decision`, {
      ...{ expectedVersion: version, decision, reason: "another package" },
    });

  it("is only flagged; a reviewer takes it out of the figure, and the quote stays as it is", async () => {
    const ids = await quoteAll(FIVE);
    const [flagged, ...rest] = await reviews();
    expect(rest).toEqual([]);
    expect(flagged).toMatchObject({
      ...{ status: "open", valuePaise: 14 * LAKH, baselineCount: 4, sourceId: String(ids[4]) },
      ...{ showroomName: "City Motors", cityName: "Hyderabad" },
    });
    if (!flagged) throw new Error("not flagged");
    expect(await now()).toMatchObject({ observations: 5 });

    expect((await api.call("editor-token", "GET", "/v1/admin/market/reviews")).status).toBe(403);
    expect((await decide("admin-token", flagged, "keep")).body).toMatchObject({
      code: "own_entry",
    });
    expect((await decide("reviewer-token", flagged, "exclude")).status).toBe(204);
    expect((await decide("reviewer-token", flagged, "keep")).status).toBe(409);
    await api.outbox.idle();
    expect(await now()).toEqual(HIDDEN);
    const offer = await api.pool.query(
      "SELECT review, withdrawn_at FROM showroom_offers WHERE id = $1",
      [ids[4]],
    );
    expect(offer.rows).toEqual([{ review: "approved", withdrawn_at: null }]);

    // Looked at again: it counts after all.
    const [again] = await reviews();
    if (!again) throw new Error("gone");
    expect((await decide("reviewer-token", again, "keep")).status).toBe(204);
    await api.outbox.idle();
    expect(await now()).toMatchObject({ observations: 5 });
  });
});

it("one that came in before there was anything to compare it with is flagged by the daily look", async () => {
  const flagged = async () =>
    (await api.pool.query<{ source_id: string }>("SELECT source_id FROM market_reviews")).rows.map(
      (row) => row.source_id,
    );
  // The quotes of the seed, far from these, in a month of their own.
  await api.pool.query("UPDATE showroom_offers SET collected_on = '2026-01-15'");
  const [first] = await quoteAll([14, 10, 10.2, 10.4]);
  expect(await flagged()).toEqual([]);
  await api.reconcileMarket();
  expect(await flagged()).toEqual([String(first)]);
});

it("refuses more than three years, and half a range", async () => {
  const path = "/v1/market/trends?city=TG-Hyderabad&variantId=thar-lx-4wd-at";
  const status = async (range: string) => (await api.call("", "GET", path + range)).status;
  expect(await status("&from=2024-01&to=2026-12")).toBe(200);
  expect(await status("&from=2023-12&to=2026-12")).toBe(400);
  expect(await status("&from=2026-12&to=2026-11")).toBe(400);
  expect(await status("&from=2026-11")).toBe(400);
});
