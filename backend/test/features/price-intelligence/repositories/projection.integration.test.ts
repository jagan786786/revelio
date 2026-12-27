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
import { announceMarketSource } from "../../../../src/shared/domain/market-source.js";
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
  { buyer = "user_buyer", on = TODAY, late = false } = {},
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
        invoice_date, invoice_key, quote_confirmed, status, reviewed_by, reviewed_at)
     SELECT $1, gen_random_uuid()::text, 'x', quote_id, 1, $3, $2, '500084', 'individual', 'cash', $4,
            '[]', $5, $6, 'an invoice', $6, upper(replace(gen_random_uuid()::text, '-', '')), true,
            'approved', 'user_admin', now()
       FROM v RETURNING id`,
    [buyer, CAR, showroomId, lines, paid, on],
  );
  const id = rows[0]?.id ?? "";
  if (late) {
    const client = await api.pool.connect();
    await announceMarketSource(client, {
      ...{ sourceType: "purchase_report", sourceId: id, version: 1 },
    });
    client.release();
  } else await take(id);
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
const paidNow = async (city = CITY, car = CAR) => {
  const path = `/v1/market/trends?city=${city}&variantId=${car}&metric=paid`;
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

/** The showroom has a new address, in another city. */
const moveAway = async (showroomId: string) => {
  await api.pool.query(
    "INSERT INTO rtos (code, state_code, name, district) VALUES ('TG-99', 'TG', 'Far', 'Far')",
  );
  await api.pool.query(
    "INSERT INTO pincodes (pincode, rto_code, locality) VALUES ('509999', 'TG-99', 'Far away')",
  );
  await api.pool.query("UPDATE showrooms SET pincode = '509999' WHERE id = $1", [showroomId]);
};

describe("a purchase that is turned down after all", () => {
  const decide = (id: string, version: number, decision: object) =>
    api.call<{ code?: string }>(
      ...(["admin-token", "POST", `/v1/admin/purchase-reports/${id}/decision`] as const),
      { expectedVersion: version, ...decision },
    );
  const invoice = { invoiceNo: "INV-1", invoiceDate: TODAY, quoteConfirmed: true };
  const no = { decision: "rejected", reason: "It is a proforma, not the invoice" };
  const counted = async () =>
    (
      await api.pool.query<{ id: string }>(
        `SELECT source_id AS id FROM market_observations
          WHERE is_current AND quality = 'eligible' ORDER BY recorded_at`,
      )
    ).rows.map((row) => row.id);

  it("never counts together with the one that replaces it, whatever the order of events", async () => {
    const [a = ""] = await boughtAtAll();
    await api.outbox.stop();
    await api.pool.query("UPDATE purchase_reports SET invoice_key = 'INV1' WHERE id = $1", [a]);
    // The replacement, not approved yet.
    const b = await bought("sri-venkateshwara", 10.1);
    await api.pool.query(
      `UPDATE purchase_reports SET status = 'received', invoice_key = NULL, invoice_date = NULL,
                                   reviewed_by = NULL, reviewed_at = NULL WHERE id = $1`,
      [b],
    );
    await take(b);
    expect((await decide(b, 1, { decision: "approved", ...invoice })).body.code).toBe(
      "invoice_counted",
    );
    expect((await decide(a, 1, no)).status).toBe(204);
    expect(await counted()).not.toContain(a);
    expect(await paidNow()).toMatchObject({ valuePaise: null, dealers: null });

    expect((await decide(b, 1, { decision: "approved", ...invoice })).status).toBe(204);
    expect(await take(b)).toBe("recorded");
    expect(await paidNow()).toMatchObject({ dealers: 5 });
    expect(await take(a)).toBe("unchanged");
    expect(await take(a)).toBe("unchanged");
    const now = await counted();
    expect(now).toHaveLength(5);
    expect(now).toContain(b);
    expect(now).not.toContain(a);
  });

  it("keeps its reason and amounts for the record: it isn't a withdrawal", async () => {
    const [a = ""] = await boughtAtAll();
    await decide(a, 1, no);
    const { rows } = await api.pool.query(
      "SELECT status, reason, evidence_ref, invoice_key FROM purchase_reports WHERE id = $1",
      [a],
    );
    expect(rows).toEqual([
      ...[{ status: "rejected", reason: no.reason, evidence_ref: "an invoice", invoice_key: null }],
    ]);
  });
});

describe("a quote that changes", () => {
  /** Reviewed quotes of the seed, as five dealers' of one month. */
  const quotedNow = async () => {
    const path = `/v1/market/trends?city=${CITY}&variantId=${CAR}&metric=payable`;
    const { periods } = (await api.app.inject({ method: "GET", url: path })).json<{
      periods: { valuePaise: number | null }[];
    }>();
    return periods.at(-1)?.valuePaise ?? null;
  };
  const quoteAll = async () => {
    const ids: number[] = [];
    for (const showroomId of SHOWROOMS) {
      const { rows } = await api.pool.query<{ id: number }>(
        `INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, source, collected_on,
                                      created_by, review)
         SELECT $1, $2, daterange($3::date - 400, $3::date - 399), 'mystery_shop', $3, 'seed', 'approved'
         RETURNING id`,
        [showroomId, CAR, TODAY],
      );
      const id = rows[0]?.id ?? 0;
      ids.push(id);
      await api.pool.query(
        `INSERT INTO market_observations
           (source_type, source_id, source_version, quality, rto_code, city, showroom_id, variant_id,
            owner_type, payment_mode, observed_on, payable_paise)
         SELECT 'showroom_offer', id::text, version, 'eligible', 'TG-09', $2, $3, $4, 'individual', 'cash',
                $5, $6 FROM showroom_offers WHERE id = $1::bigint`,
        [String(id), CITY, showroomId, CAR, TODAY, 10 * LAKH],
      );
    }
    await market(api.pool).rebuild(MONTH);
    return ids;
  };

  it("takes its month off the page until that is worked out again, also with events stopped", async () => {
    const [id = 0] = await quoteAll();
    await api.outbox.stop();
    expect(await quotedNow()).toBe(10 * LAKH);
    const gone = await api.call("admin-token", "POST", `/v1/admin/showroom-offers/${id}/withdraw`, {
      reason: "Not a real quote",
    });
    expect(gone.status, JSON.stringify(gone.body)).toBe(200);
    expect(await quotedNow()).toBeNull();
  });

  it("an older run that finishes later doesn't bring the month back", async () => {
    const [id = 0] = await quoteAll();
    await api.outbox.stop();
    const admin: PoolClient = await api.pool.connect();
    try {
      await admin.query("BEGIN");
      const [ref, version] = [{ sourceType: "showroom_offer", sourceId: String(id) }, 2] as const;
      await announceMarketSource(admin, { ...ref, version });
      // It has read the quote as it was, and waits for its turn.
      const older = market(connect("sweep"));
      const seen = await older.read(ref);
      const run = seen && older.record(seen, true, null);
      const waiting = `SELECT 1 FROM pg_stat_activity WHERE application_name = 'sweep'
                          AND datname = current_database() AND wait_event_type = 'Lock'`;
      await expect.poll(async () => (await api.pool.query(waiting)).rowCount).toBe(1);
      await admin.query("UPDATE showroom_offers SET version = 2 WHERE id = $1", [id]);
      await admin.query("COMMIT");
      expect(await run).toBe("moved_on");
      expect(await quotedNow()).toBeNull();
    } finally {
      await admin.query("ROLLBACK");
      admin.release();
    }
  });
});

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

  it("no event needs to arrive for that: it is hidden from the approval on", async () => {
    await boughtAtAll();
    // Another car, which the two have nothing to do with, stays.
    await api.pool.query(
      `INSERT INTO market_monthly (metric, city, variant_id, owner_type, payment_mode, month,
                                   median_value, sample_size, dealer_count, policy_version)
       SELECT 'paid', $1, id, 'individual', 'cash', date_trunc('month', $2::date), 100, 5, 5, 1
         FROM variants WHERE id <> $3 LIMIT 1`,
      [CITY, TODAY, CAR],
    );
    await api.outbox.stop();
    await approvedDealer(api, "editor-token", ["deccan-auto", "metro-motors"]);
    expect(await paidNow()).toMatchObject({ valuePaise: null, dealers: null });
    const other = await api.pool.query<{ id: string }>(
      "SELECT variant_id AS id FROM market_monthly WHERE variant_id <> $1",
      [CAR],
    );
    expect(await paidNow(CITY, other.rows[0]?.id)).toMatchObject({ dealers: 5 });

    // Working the month out once more isn't enough; only the new owner in every record is.
    await market(api.pool).rebuild(MONTH);
    const link = (id: string) => market(connect()).linkShowroom(id);
    await link("deccan-auto");
    expect(await paidNow()).toMatchObject({ valuePaise: null });
    await link("metro-motors");
    const { rows } = await api.pool.query(
      `SELECT dealer_count FROM market_monthly WHERE metric = 'paid' AND variant_id = $1`,
      [CAR],
    );
    expect(rows).toEqual([{ dealer_count: 4 }]);
  });

  it("the insurance range hides as soon, without an event", async () => {
    const package_ = "comprehensive|1|";
    await boughtAtAll();
    await api.pool.query(
      `UPDATE market_observations SET source_type = 'showroom_offer', insurance_paise = 5000000,
                                      insurance_package = $1`,
      [package_],
    );
    const groups = async () => {
      const url = `/v1/market/insurance?city=${CITY}&variantId=${CAR}`;
      const response = await api.app.inject({ method: "GET", url });
      expect(response.headers["cache-control"]).toBe("no-store");
      return response.json<{ groups: { dealers: number }[] }>().groups;
    };
    expect(await groups()).toMatchObject([{ dealers: 5 }]);
    await api.outbox.stop();
    await approvedDealer(api, "editor-token", ["deccan-auto", "metro-motors"]);
    expect(await groups()).toEqual([]);
  });

  it("the daily comparison finds a dealer that no event told of", async () => {
    await boughtAtAll();
    await api.outbox.stop();
    await approvedDealer(api, "editor-token", ["deccan-auto", "metro-motors"]);
    await api.reconcileMarket();
    const { rows } = await api.pool.query(
      `SELECT 1 FROM market_observations
        WHERE source_type = 'purchase_report' AND dealer_id IS NOT NULL`,
    );
    expect(rows).toHaveLength(2);
  });

  it("a purchase that is worked in late is still the dealer's and the place's of its approval", async () => {
    const first = await approvedDealer(api, "editor-token", ["deccan-auto"]);
    await api.outbox.idle();
    await api.outbox.stop();
    const id = await bought("deccan-auto", 10, { late: true });
    const ended = await api.call(
      ...([
        "admin-token",
        "POST",
        `/v1/admin/dealer-branches/${first.branches[0] ?? ""}/decision`,
      ] as const),
      { decision: "rejected", version: 2, reason: "They sold the showroom" },
    );
    expect(ended.status).toBe(204);
    await approvedDealer(api, "support-token", ["deccan-auto"]);
    await moveAway("deccan-auto");
    expect(await take(id)).toBe("recorded");
    expect(await owners()).toEqual([{ dealer_id: first.dealerId, dealer_certain: true }]);
    const { rows } = await api.pool.query("SELECT city FROM market_observations");
    expect(rows).toEqual([{ city: CITY }]);
  });
});

describe("a correction of a quote nobody has worked in yet", () => {
  it("is still the dealer's and the place's of the quote it corrects", async () => {
    const { rows } = await api.pool.query<{ id: number }>(
      `SELECT id FROM showroom_offers WHERE showroom_id = 'deccan-auto' AND upper_inf(valid_during)
        ORDER BY id LIMIT 1`,
    );
    const wrong = rows[0]?.id ?? 0;
    const first = await approvedDealer(api, "editor-token", ["deccan-auto"]);
    await api.outbox.idle();
    await api.outbox.stop();
    const announce = async (id: number, version: number) => {
      const client = await api.pool.connect();
      const source = { sourceType: "showroom_offer", sourceId: String(id), version } as const;
      await announceMarketSource(client, source).finally(() => {
        client.release();
      });
    };
    await announce(wrong, 1);
    // It goes to another dealer and moves; only then somebody corrects the quote.
    const path = `/v1/admin/dealer-branches/${first.branches[0] ?? ""}/decision`;
    const decision = { decision: "rejected", version: 2, reason: "They sold the showroom" };
    expect((await api.call("admin-token", "POST", path, decision)).status).toBe(204);
    await approvedDealer(api, "support-token", ["deccan-auto"]);
    const corrections: number[] = [wrong];
    for (let n = 0; n < 2; n += 1) {
      await api.pool.query(
        `UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'a typo' WHERE id = $1`,
        [corrections.at(-1)],
      );
      const made = await api.pool.query<{ id: number }>(
        `INSERT INTO showroom_offers (showroom_id, variant_id, owner_type, valid_during, source,
                                      collected_on, created_by, replaces_id)
         SELECT showroom_id, variant_id, owner_type, valid_during, source, collected_on, 'x', id
           FROM showroom_offers WHERE id = $1 RETURNING id`,
        [corrections.at(-1)],
      );
      corrections.push(made.rows[0]?.id ?? 0);
    }
    await moveAway("deccan-auto");
    await announce(corrections[2] ?? 0, 1); // the one in between was never announced
    const origins = await api.pool.query(
      `SELECT dealer_id, rto_code <> 'TG-99' AS there FROM market_origins
        WHERE source_type = 'showroom_offer' AND source_id = ANY ($1) ORDER BY source_id::int`,
      [corrections.map(String)],
    );
    expect(origins.rows).toEqual([
      { dealer_id: first.dealerId, there: true },
      { dealer_id: first.dealerId, there: true },
    ]);
  });
});

describe("where it was", () => {
  it("an RTO that gets another city takes its figures along", async () => {
    await boughtAtAll();
    const { rows } = await api.pool.query<{ code: string }>(
      "SELECT DISTINCT rto_code AS code FROM market_observations",
    );
    await api.outbox.stop();
    for (const { code } of rows) {
      const changed = await api.call("admin-token", "PUT", `/v1/admin/rtos/${code}`, {
        ...{ name: "An office", district: "Ranga Reddy", city: "Cyberabad" },
      });
      expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    }
    expect(await paidNow()).toMatchObject({ valuePaise: null });
    for (const { code } of rows) await market(api.pool).relocate(code);
    expect(await paidNow()).toMatchObject({ valuePaise: null });
    expect(await paidNow("TG-Cyberabad")).toMatchObject({ dealers: 5 });
  });

  it("a showroom that moves leaves its past where it was", async () => {
    const ids = await boughtAtAll();
    await moveAway("sri-venkateshwara");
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

it("a price whose source has changed since says nothing about what is usual", async () => {
  const ids = await boughtAtAll([10, 10, 10, 10, 10]);
  await api.pool.query(
    "UPDATE market_observations SET payable_paise = payable_paise * 2, is_stale = true WHERE source_id = ANY ($1)",
    [ids.slice(1)],
  );
  await market(api.pool).flagUnusual(MONTH);
  expect(await flags()).toEqual([]);
  // The same prices, up to date: now the first one stands out.
  await api.pool.query("UPDATE market_observations SET is_stale = false");
  await market(api.pool).flagUnusual(MONTH);
  expect((await flags()).map((flag) => flag.source_id)).toEqual([ids[0]]);
});
