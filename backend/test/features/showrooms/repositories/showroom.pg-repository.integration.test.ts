import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPool } from "../../../../src/shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../../src/shared/testing/database.js";
import { rupees } from "../../../../src/shared/utils/money.js";
import { todayInIndia } from "../../../../src/shared/utils/time.js";
import { databasePricing, auditLines } from "../../../../src/testing/pricing.js";
import {
  OfferVersionConflictError,
  VariantNotSoldHereError,
} from "../../../../src/features/showrooms/errors/showroom.errors.js";
import { offerVisibility } from "../../../../src/features/showrooms/engine/offer-visibility.js";
import { ShowroomService } from "../../../../src/features/showrooms/services/showroom.service.js";
import { PostgresShowroomRepository } from "../../../../src/features/showrooms/repositories/showroom.pg-repository.js";

const KONDAPUR = { latitude: 17.4645, longitude: 78.364, stateCode: "TG" };
const today = todayInIndia(new Date());

describe("showrooms on real Postgres (migrated and seeded)", () => {
  let database: TestDatabase;
  let repository: PostgresShowroomRepository;
  let url: string;

  beforeEach(async () => {
    database = await createTestDatabase();
    repository = new PostgresShowroomRepository(database.pool, 3_650);
    url = database.url;
  });
  afterEach(async () => {
    await database.drop();
  });

  it("finds seeded showrooms by distance, with charges, benefits and history", async () => {
    const { offers: all, total } = await repository.findOffersNear({
      variantId: "thar-lx-4wd-at",
      origin: KONDAPUR,
      radiusKm: 20,
      asOf: today,
      ranking: "distance",
      required: ["ex_showroom", "insurance"],
      ownerType: "individual" as const,
      quotesFor: ["individual" as const],
      differences: [],
      limit: 50,
    });
    expect(total).toBe(6);
    expect(all).toHaveLength(6);
    const distances = all.map((entry) => entry.distanceKm);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(all[0]?.showroom.id).toBe("sri-venkateshwara"); // 0 km
    const deccan = all.find((entry) => entry.showroom.id === "deccan-auto");
    expect(deccan?.offer.charges.map((c) => c.code)).toContain("accessories");
    expect(deccan?.offer.benefits).toHaveLength(1);
    expect(deccan?.history).toHaveLength(2); // the earlier quote and today's

    const { offers: close } = await repository.findOffersNear({
      variantId: "thar-lx-4wd-at",
      origin: KONDAPUR,
      radiusKm: 3,
      asOf: today,
      ranking: "distance",
      required: ["ex_showroom", "insurance"],
      ownerType: "individual" as const,
      quotesFor: ["individual" as const],
      differences: [],
      limit: 50,
    });
    expect(close.length).toBeGreaterThan(0);
    expect(close.length).toBeLessThan(6);
    expect(close.every((entry) => entry.distanceKm <= 3)).toBe(true);
  });

  it("compares the seeded showrooms end to end", async () => {
    const fair = databasePricing(database.pool, true);
    const service = new ShowroomService(repository, fair, auditLines);
    const result = await service.compare({
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      radiusKm: 20,
      ranking: "price",
      ownerType: "individual",
      paymentMode: "cash",
    });
    const payables = result.offers.map((o) => o.evaluation.payable);
    expect(payables).toEqual([...payables].sort((a, b) => a - b));
    const kukatpally = result.offers.find((o) => o.showroom.id === "kukatpally-auto")?.evaluation;
    expect(kukatpally?.payable).toBe((kukatpally?.quoted ?? 0) - rupees(15_000)); // corporate one is conditional
    const metro = result.offers.find((o) => o.showroom.id === "metro-motors")?.evaluation;
    expect(metro?.includedValue).toBe(rupees(24_000));
    expect(metro?.confidence).toBe("estimated"); // a buyer report
  });

  it("publishes offers from two processes in order, never as a spurious race", async () => {
    const secondPool = createPool({ connectionString: url, max: 2 });
    const other = new PostgresShowroomRepository(secondPool, 3_650);
    const offer = (effectiveFrom: string) => ({
      showroomId: "lakshmi-motors",
      variantId: "thar-lx-4wd-at",
      ownerType: "individual" as const,
      effectiveFrom,
      waitingDays: 10,
      source: "dealer_quote" as const,
      collectedOn: today,
      notes: null,
      charges: [{ code: "ex_showroom", amount: rupees(15_25_000) }],
      benefits: [],
      insurance: null,
      createdBy: "test",
    });
    try {
      for (let round = 1; round <= 5; round += 1) {
        const month = String(round).padStart(2, "0");
        const results = await Promise.allSettled([
          repository.publishOffer(offer(`2030-${month}-01`)),
          other.publishOffer(offer(`2030-${month}-15`)),
        ]);
        for (const result of results) {
          if (result.status === "rejected") {
            expect(result.reason).toBeInstanceOf(OfferVersionConflictError);
            expect((result.reason as Error).message).toMatch(/must start after it/);
          }
        }
      }
      const { rows } = await database.pool.query<{ open: number }>(
        `SELECT count(*)::int AS open FROM showroom_offers
          WHERE showroom_id = 'lakshmi-motors' AND variant_id = 'thar-lx-4wd-at' AND upper_inf(valid_during)`,
      );
      expect(rows[0]?.open).toBe(1);
    } finally {
      await secondPool.end();
    }
  });

  it("refuses an offer for a car of another brand", async () => {
    await expect(
      repository.publishOffer({
        showroomId: "lakshmi-motors",
        variantId: "creta-sx-o",
        ownerType: "individual",
        effectiveFrom: "2031-01-01",
        waitingDays: null,
        source: "dealer_quote",
        collectedOn: today,
        notes: null,
        charges: [{ code: "ex_showroom", amount: rupees(15_00_000) }],
        benefits: [],
        insurance: null,
        createdBy: "test",
      }),
    ).rejects.toBeInstanceOf(VariantNotSoldHereError);
  });

  it("treats SQL injection payloads as plain values", async () => {
    await expect(repository.findShowroom("x' OR '1'='1")).resolves.toBeNull();
    await expect(repository.findPincodeLocation("500084' --")).resolves.toBeNull();
    await expect(
      repository.findContact("deccan-auto'; DROP TABLE showrooms; --", "thar-lx-4wd-at"),
    ).resolves.toBeNull();
    await expect(repository.findShowroom("deccan-auto")).resolves.not.toBeNull();
  });

  it("cuts the list by the buyer's ranking, not by distance", async () => {
    const query = {
      variantId: "thar-lx-4wd-at",
      origin: KONDAPUR,
      radiusKm: 20,
      asOf: today,
      required: ["ex_showroom", "insurance"],
      ownerType: "individual" as const,
      quotesFor: ["individual" as const],
      differences: [],
    };
    const full = await repository.findOffersNear({ ...query, ranking: "price", limit: 50 });
    const top2 = await repository.findOffersNear({ ...query, ranking: "price", limit: 2 });
    const nearest2 = await repository.findOffersNear({ ...query, ranking: "distance", limit: 2 });
    expect(top2.total).toBe(6);
    expect(top2.offers.map((o) => o.showroom.id)).toEqual(
      full.offers.slice(0, 2).map((o) => o.showroom.id),
    );
    // The two cheapest aren't the two nearest, so a distance cut would have lost them.
    expect(top2.offers.map((o) => o.showroom.id)).not.toEqual(
      nearest2.offers.map((o) => o.showroom.id),
    );
  });

  it("50 quotes that leave charges out can't push a complete one off the list", async () => {
    const { rows: brand } = await database.pool.query<{ id: number }>(
      "SELECT brand_id AS id FROM showrooms WHERE id = 'deccan-auto'",
    );
    // Nearer, cheaper and quicker than every complete quote, but with most charges missing.
    await database.pool.query(
      `WITH s AS (
         INSERT INTO showrooms (id, brand_id, name, address, area, pincode, latitude, longitude, phone)
         SELECT 'partial-' || g, $1, 'Partial ' || g, 'Kondapur road', 'Kondapur', '500084',
                17.4645, 78.364, '+914023456700' FROM generate_series(1, 50) g
         RETURNING id),
       o AS (
         INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, waiting_days, source,
                                      collected_on, created_by, review)
         SELECT id, 'thar-lx-4wd-at', daterange($2::date, NULL), 0, 'dealer_quote', $2::date, 'x',
                'approved'
           FROM s RETURNING id)
       INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
       SELECT o.id, c.code, 100000 FROM o, unnest(ARRAY['ex_showroom', 'insurance']) AS c (code)`,
      [brand[0]?.id, today],
    );
    const service = new ShowroomService(repository, databasePricing(database.pool), auditLines);
    try {
      for (const ranking of ["value", "price", "distance", "delivery"] as const) {
        const { offers, total } = await service.compare({
          variantId: "thar-lx-4wd-at",
          pincode: "500084",
          radiusKm: 20,
          ranking,
          ownerType: "individual",
          paymentMode: "cash",
        });
        expect(total).toBeGreaterThan(50);
        expect(offers).toHaveLength(50);
        const complete = offers.map((offer) => offer.evaluation.complete);
        expect(complete[0], ranking).toBe(true);
        expect(complete, ranking).toEqual([...complete].sort((a, b) => Number(b) - Number(a)));
      }
    } finally {
      await database.pool.query("UPDATE showrooms SET is_active = false WHERE id LIKE 'partial-%'");
    }
  });

  it("the range is over every complete quote, also when the dearest is on no page", async () => {
    // 51 complete quotes, each ₹1,000 dearer than the last, for a car nobody else quotes.
    await database.pool.query(
      `WITH s AS (
         INSERT INTO showrooms (id, brand_id, name, address, area, pincode, latitude, longitude, phone)
         SELECT 'range-' || lpad(g::text, 2, '0'), (SELECT id FROM brands WHERE name = 'Hyundai'),
                'Range ' || g, 'Kondapur road', 'Kondapur', '500084', 17.4645, 78.364, '+914023456700'
           FROM generate_series(1, 51) g
         RETURNING id),
       o AS (
         INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, source, collected_on,
                                      created_by, review)
         SELECT id, 'creta-sx-o', daterange($1::date, NULL), 'dealer_quote', $1::date, 'x', 'approved'
           FROM s RETURNING id, right(showroom_id, 2)::int AS n)
       INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
       SELECT o.id, c.code, CASE c.code WHEN 'ex_showroom' THEN 161800000 + o.n * 100000 ELSE 100000 END
         FROM o, unnest(ARRAY['ex_showroom', 'road_tax', 'road_safety_cess', 'registration', 'hsrp',
                              'smart_card', 'tcs', 'insurance']) AS c (code)`,
      [today],
    );
    const service = new ShowroomService(repository, databasePricing(database.pool), auditLines);
    const compare = (ranking: "price" | "distance", radiusKm = 20) =>
      service.compare({
        variantId: "creta-sx-o",
        pincode: "500084",
        radiusKm,
        ranking,
        ownerType: "individual",
        paymentMode: "cash",
      });
    const total = (n: number) => 161800000 + n * 100000 + 7 * 100000;
    const { offers, extremes, total: matched } = await compare("price");
    expect([matched, offers.length]).toEqual([51, 50]);
    expect(offers.map((entry) => entry.showroom.id)).not.toContain("range-51");
    expect(extremes).toMatchObject({
      completeOffers: 51,
      lowestPayable: total(1),
      highestPayable: total(51),
    });
    expect(offers.filter((entry) => entry.badges.includes("lowest_price"))).toHaveLength(1);

    // Make the one that is cut from the distance list (last by id) the cheapest: nobody on the
    // list may wear its badge.
    await database.pool.query(
      `UPDATE showroom_offer_charges c SET amount_paise = 100000000 FROM showroom_offers o
        WHERE o.id = c.offer_id AND o.showroom_id = 'range-51' AND c.code = 'ex_showroom'`,
    );
    const near = await compare("distance");
    expect(near.extremes.lowestPayable).toBe(100000000 + 7 * 100000);
    expect(near.offers.some((entry) => entry.badges.includes("lowest_price"))).toBe(false);
  });

  it("the database and the engine agree on which quotes buyers may see", async () => {
    const day = (n: number) => todayInIndia(new Date(Date.now() + n * 86_400_000));
    await database.pool.query(
      `INSERT INTO showrooms (id, brand_id, name, address, area, pincode, latitude, longitude, phone)
       SELECT 'parity', brand_id, 'Parity', address, area, pincode, latitude, longitude, phone
         FROM showrooms WHERE id = 'lakshmi-motors'`,
    );
    const { rows: ids } = await database.pool.query<{ id: number }>(
      `INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, source, collected_on, created_by)
       VALUES ('parity', 'thar-lx-4wd-at', daterange($1::date, NULL), 'dealer_quote', $1::date, 'x')
       RETURNING id`,
      [today],
    );
    const id = ids[0]?.id ?? 0;
    const strict = new PostgresShowroomRepository(database.pool, 45);
    const seen = new Set<string>();
    for (const review of [null, "approved", "rejected"] as const) {
      for (const [from, until] of [
        [-5, null],
        [-5, 0],
        [-5, 1],
        [0, null],
        [1, null],
      ] as const) {
        for (const collected of [0, -45, -46]) {
          for (const withdrawnAt of [null, new Date()]) {
            const offer = {
              review,
              validFrom: day(from),
              validUntil: until === null ? null : day(until),
              collectedOn: day(collected),
              withdrawnAt,
            };
            await database.pool.query(
              `UPDATE showroom_offers SET review = $2, valid_during = daterange($3::date, $4::date),
                      collected_on = $5, withdrawn_at = $6,
                      withdrawn_reason = CASE WHEN $6::timestamptz IS NULL THEN NULL ELSE 'test' END
                WHERE id = $1`,
              [id, review, offer.validFrom, offer.validUntil, offer.collectedOn, withdrawnAt],
            );
            const listed = await strict.findCurrentOffers("parity", today);
            const visibility = offerVisibility(offer, today, 45);
            seen.add(visibility);
            const same = listed.some((entry) => entry.id === id) === (visibility === "visible");
            expect(same, JSON.stringify({ ...offer, visibility })).toBe(true);
          }
        }
      }
    }
    expect(seen.size).toBe(7); // every reason came up
  });

  it("enforces the rules in the database too", async () => {
    // A bad phone number, overlapping offers: refused by constraints, whatever the code path.
    await expect(
      database.pool.query("UPDATE showrooms SET phone = '12345' WHERE id = 'deccan-auto'"),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      database.pool.query(
        `INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, source, collected_on, created_by)
         VALUES ('deccan-auto', 'thar-lx-4wd-at', daterange(CURRENT_DATE - 1, NULL), 'dealer_quote', CURRENT_DATE, 'x')`,
      ),
    ).rejects.toMatchObject({ code: "23P01" });
  });

  it("history counts every unconditional money-off benefit, like the comparison", async () => {
    const { id } = await repository.publishOffer({
      showroomId: "city-motors",
      variantId: "thar-lx-4wd-at",
      ownerType: "individual" as const,
      effectiveFrom: today,
      waitingDays: 20,
      source: "dealer_quote",
      collectedOn: today,
      notes: null,
      charges: [
        { code: "ex_showroom", amount: rupees(15_25_000) },
        { code: "road_tax", amount: rupees(2_74_500) },
        { code: "registration", amount: rupees(600) },
        { code: "insurance", amount: rupees(43_000) },
      ],
      benefits: [
        {
          kind: "exchange_bonus",
          description: "Exchange bonus for everyone",
          value: rupees(10_000),
          conditions: null,
        },
      ],
      insurance: null,
      createdBy: "test",
    });
    await database.pool.query("UPDATE showroom_offers SET review = 'approved' WHERE id = $1", [id]);
    const fair = databasePricing(database.pool);
    const service = new ShowroomService(repository, fair, auditLines);
    const result = await service.compare({
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      radiusKm: 20,
      ranking: "value",
      ownerType: "individual",
      paymentMode: "cash",
    });
    const city = result.offers.find((o) => o.showroom.id === "city-motors");
    expect(city?.evaluation.cashDiscount).toBe(rupees(10_000));
    expect(city?.history.at(-1)?.payable).toBe(city?.evaluation.payable);
  });
});
