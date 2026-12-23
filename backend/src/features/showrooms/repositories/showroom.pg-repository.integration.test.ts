import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPool } from "../../../shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../shared/testing/database.js";
import { rupees } from "../../../shared/utils/money.js";
import { todayInIndia } from "../../../shared/utils/time.js";
import { CachedFairPriceRepository } from "../../fair-price/repositories/fair-price.cached-repository.js";
import { PostgresFairPriceRepository } from "../../fair-price/repositories/fair-price.pg-repository.js";
import { FairPriceService } from "../../fair-price/services/fair-price.service.js";
import { PostgresEnquiryRepository } from "../../enquiries/repositories/enquiry.pg-repository.js";
import { auditQuote, type QuoteLine } from "../../quote-audit/index.js";
import { OfferVersionConflictError, VariantNotSoldHereError } from "../errors/showroom.errors.js";
import { ShowroomService } from "../services/showroom.service.js";
import { PostgresShowroomRepository } from "./showroom.pg-repository.js";

const KONDAPUR = { latitude: 17.4645, longitude: 78.364 };
const today = todayInIndia(new Date());

describe("showrooms and enquiries on real Postgres (migrated and seeded)", () => {
  let database: TestDatabase;
  let repository: PostgresShowroomRepository;
  let url: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    repository = new PostgresShowroomRepository(database.pool, 3_650);
    url = (database.pool as unknown as { options: { connectionString: string } }).options
      .connectionString;
  });
  afterAll(async () => {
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
      limit: 50,
    });
    expect(close.length).toBeGreaterThan(0);
    expect(close.length).toBeLessThan(6);
    expect(close.every((entry) => entry.distanceKm <= 3)).toBe(true);
  });

  it("compares the seeded showrooms end to end", async () => {
    const fair = new FairPriceService(
      new CachedFairPriceRepository(new PostgresFairPriceRepository(database.pool), {
        ttlMs: 60_000,
      }),
    );
    const service = new ShowroomService(repository, fair, (charges, f) =>
      auditQuote(charges as QuoteLine[], f),
    );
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
    const other = new PostgresShowroomRepository(
      createPool({ connectionString: url, max: 2 }),
      3_650,
    );
    const offer = (effectiveFrom: string) => ({
      showroomId: "lakshmi-motors",
      variantId: "thar-lx-4wd-at",
      effectiveFrom,
      waitingDays: 10,
      source: "dealer_quote" as const,
      collectedOn: today,
      notes: null,
      charges: [{ code: "ex_showroom", amount: rupees(15_25_000) }],
      benefits: [],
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
      await (other as unknown as { pool: { end: () => Promise<void> } }).pool.end();
    }
  });

  it("refuses an offer for a car of another brand", async () => {
    await expect(
      repository.publishOffer({
        showroomId: "lakshmi-motors",
        variantId: "creta-sx-o",
        effectiveFrom: "2031-01-01",
        waitingDays: null,
        source: "dealer_quote",
        collectedOn: today,
        notes: null,
        charges: [{ code: "ex_showroom", amount: rupees(15_00_000) }],
        benefits: [],
        createdBy: "test",
      }),
    ).rejects.toBeInstanceOf(VariantNotSoldHereError);
  });

  it("stores ONE enquiry when the same key arrives from two processes at once", async () => {
    const first = new PostgresEnquiryRepository(database.pool);
    const secondPool = createPool({ connectionString: url, max: 2 });
    const second = new PostgresEnquiryRepository(secondPool);
    const enquiry = {
      userId: "user_race",
      idempotencyKey: "double-click-001",
      showroomId: "deccan-auto",
      variantId: "thar-lx-4wd-at",
      offerId: null,
      buyerName: "Sai",
      phone: "+919849000000",
      preferredContact: "call" as const,
      message: null,
    };
    try {
      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) => (i % 2 ? second : first).createOnce(enquiry)),
      );
      expect(new Set(results.map((r) => r.enquiry.id)).size).toBe(1);
      expect(results.filter((r) => r.created)).toHaveLength(1);
      const { rows } = await database.pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM enquiries WHERE user_id = 'user_race'",
      );
      expect(rows[0]?.n).toBe(1);
    } finally {
      await secondPool.end();
    }
  });

  it("lists a user's enquiries with the showroom's and car's names, and only theirs", async () => {
    const enquiries = new PostgresEnquiryRepository(database.pool);
    const [mine] = await enquiries.listForUser("user_race", 10);
    expect(mine).toMatchObject({ showroomId: "deccan-auto", buyerName: "Sai" });
    expect(mine?.showroomName).toMatch(/\S/);
    expect(mine?.variantName).toMatch(/Thar/);
    await expect(enquiries.listForUser("user_race' OR '1'='1", 10)).resolves.toEqual([]);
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
                                      collected_on, created_by)
         SELECT id, 'thar-lx-4wd-at', daterange($2::date, NULL), 0, 'dealer_quote', $2::date, 'x'
           FROM s RETURNING id)
       INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
       SELECT o.id, c.code, 100000 FROM o, unnest(ARRAY['ex_showroom', 'insurance']) AS c (code)`,
      [brand[0]?.id, today],
    );
    const service = new ShowroomService(
      repository,
      new FairPriceService(new PostgresFairPriceRepository(database.pool)),
      (charges, fair) => auditQuote(charges as QuoteLine[], fair),
    );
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
    await repository.publishOffer({
      showroomId: "city-motors",
      variantId: "thar-lx-4wd-at",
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
      createdBy: "test",
    });
    const fair = new FairPriceService(new PostgresFairPriceRepository(database.pool));
    const service = new ShowroomService(repository, fair, (charges, f) =>
      auditQuote(charges as QuoteLine[], f),
    );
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
