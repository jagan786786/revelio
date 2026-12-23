import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate } from "../../../shared/database/migrator.js";
import { rupees } from "../../../shared/utils/money.js";
import { createPool } from "../../../shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../shared/testing/database.js";
import {
  PriceVersionConflictError,
  StateNotServedError,
  VariantNotFoundError,
} from "../errors/fair-price.errors.js";
import { CachedFairPriceRepository } from "./fair-price.cached-repository.js";
import { PostgresFairPriceRepository } from "./fair-price.pg-repository.js";
import { FairPriceService } from "../services/fair-price.service.js";

describe("PostgresFairPriceRepository (real Postgres, migrated and seeded)", () => {
  let database: TestDatabase;
  let repository: PostgresFairPriceRepository;
  let service: FairPriceService;

  beforeAll(async () => {
    database = await createTestDatabase();
    repository = new PostgresFairPriceRepository(database.pool);
    service = new FairPriceService(repository, () => new Date("2026-12-11T06:00:00Z"));
  });

  afterAll(async () => {
    await database.drop();
  });

  it("re-running migrations is a no-op", async () => {
    await expect(migrate(database.pool)).resolves.toEqual([]);
  });

  it("walks pincode → RTO → state", async () => {
    await expect(repository.findLocation("500084")).resolves.toEqual({
      pincode: "500084",
      locality: "Kondapur",
      rtoCode: "TG-07",
      rtoName: "Ranga Reddy (Kondapur)",
      district: "Ranga Reddy",
      stateCode: "TG",
      stateName: "Telangana",
    });
    await expect(repository.findLocation("110001")).resolves.toBeNull();
  });

  it("lists active variants with brand and model", async () => {
    const variants = await repository.listActiveVariants();
    expect(variants.map((variant) => variant.id)).toEqual([
      "creta-sx-o",
      "thar-lx-4wd-at",
      "nexon-creative-plus",
      "nexon-ev-creative-45",
    ]);
  });

  it("loads only the rules valid on the date for the location's jurisdictions", async () => {
    const location = await repository.findLocation("500084");
    if (!location) throw new Error("seed is missing 500084");

    const beforeCess = await repository.listTaxRules(location, "2026-02-01");
    const in2027 = await repository.listTaxRules(location, "2027-01-01");

    expect(beforeCess.map((rule) => rule.component)).not.toContain("road_safety_cess");
    expect(in2027.some((rule) => rule.notes === "EV road tax waiver")).toBe(false);
    expect(in2027.find((rule) => rule.component === "tcs")).toMatchObject({
      jurisdiction: { level: "country", code: "IN" },
      charge: { kind: "percent", rate: 100 },
    });
  });

  it("prices the seeded Thar end to end, matching the engine's unit-tested figures", async () => {
    const result = await service.calculate({
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      ownerType: "individual",
      paymentMode: "cash",
    });

    expect(result.asOf).toBe("2026-12-11");
    expect(result.fixedTotal).toBe(rupees(18_21_650));
    expect(result.onRoad).toEqual({ low: rupees(18_59_623), high: rupees(18_65_723) });
  });

  it("gives identical answers through the cache, and stays correct under 50 parallel requests", async () => {
    const cached = new FairPriceService(
      new CachedFairPriceRepository(repository, { ttlMs: 60_000 }),
      () => new Date("2026-12-11T06:00:00Z"),
    );
    const request = {
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      ownerType: "individual",
      paymentMode: "cash",
    } as const;
    const expected = await service.calculate(request);
    const results = await Promise.all(Array.from({ length: 50 }, () => cached.calculate(request)));
    for (const result of results) expect(result).toEqual(expected);
  });

  it("treats SQL injection payloads as plain values (parameterised queries)", async () => {
    // Called directly, without the request validation in front, to prove the SQL itself is safe.
    await expect(repository.findLocation("500084' OR '1'='1")).resolves.toBeNull();
    await expect(repository.findActiveVariant("x'; DROP TABLE variants; --")).resolves.toBeNull();
    await expect(
      repository.findExShowroomPrice("thar-lx-4wd-at' --", "TG", "2026-12-11"),
    ).resolves.toBeNull();
    // Nothing was dropped or changed.
    await expect(repository.listActiveVariants()).resolves.not.toHaveLength(0);
    await expect(repository.findActiveVariant("thar-lx-4wd-at")).resolves.not.toBeNull();
  });

  describe("publishing a new ex-showroom price", () => {
    const newPrice = {
      variantId: "creta-sx-o",
      stateCode: "TG",
      amount: rupees(16_49_000),
      effectiveFrom: "2027-01-01",
      source: "Hyundai price list, Jan 2027",
      sourceUrl: "https://example.com/price-list",
      createdBy: "user_test_admin",
    };

    /** These tests are about dates; the amounts have their own (price-policy). */
    const anyAmount = () => undefined;

    it("closes the open version the day before and keeps history", async () => {
      const published = await repository.publishExShowroomPrice(newPrice, anyAmount);

      expect(published).toMatchObject({ validFrom: "2027-01-01", amount: rupees(16_49_000) });
      expect(published.supersededId).toEqual(expect.any(Number));
      await expect(
        repository.findExShowroomPrice("creta-sx-o", "TG", "2026-12-31"),
      ).resolves.toMatchObject({ amount: rupees(16_18_000) });
      await expect(
        repository.findExShowroomPrice("creta-sx-o", "TG", "2027-01-01"),
      ).resolves.toMatchObject({ amount: rupees(16_49_000) });
    });

    it("refuses a price that doesn't start after the current one", async () => {
      await expect(repository.publishExShowroomPrice(newPrice, anyAmount)).rejects.toBeInstanceOf(
        PriceVersionConflictError,
      );
    });

    it("lets only one of two simultaneous publishes win", async () => {
      const attempt = (rupeesAmount: number) =>
        repository.publishExShowroomPrice(
          {
            ...newPrice,
            amount: rupees(rupeesAmount),
            effectiveFrom: "2027-04-01",
          },
          anyAmount,
        );

      const results = await Promise.allSettled([attempt(16_99_000), attempt(17_09_000)]);

      expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      const [failure] = results.filter((result) => result.status === "rejected");
      expect(failure?.reason).toBeInstanceOf(PriceVersionConflictError);
    });

    it("handles publishes from two processes in order, never as a spurious race", async () => {
      // Two pools = two server processes sharing one database. Each round, both publish a
      // different, later start date at the same moment. Done in order, the earlier date
      // lands first and the later one supersedes it; or the later lands first and the
      // earlier is refused as "must start after". Either way both outcomes are decided by
      // the data, never "published at the same time, retry".
      const url = (database.pool as unknown as { options: { connectionString: string } }).options
        .connectionString;
      const otherProcess = new PostgresFairPriceRepository(
        createPool({ connectionString: url, max: 2 }),
      );
      try {
        for (let round = 0; round < 10; round += 1) {
          const month = String(round + 1).padStart(2, "0");
          const results = await Promise.allSettled([
            repository.publishExShowroomPrice(
              {
                ...newPrice,
                variantId: "nexon-creative-plus",
                effectiveFrom: `2028-${month}-01`,
              },
              anyAmount,
            ),
            otherProcess.publishExShowroomPrice(
              {
                ...newPrice,
                variantId: "nexon-creative-plus",
                effectiveFrom: `2028-${month}-15`,
              },
              anyAmount,
            ),
          ]);
          for (const result of results) {
            if (result.status === "rejected") {
              expect(result.reason).toBeInstanceOf(PriceVersionConflictError);
              expect((result.reason as Error).message).toMatch(/A new price must start after it/);
            }
          }
          // The later date always ends up as the open version.
          await expect(
            repository.findExShowroomPrice("nexon-creative-plus", "TG", `2028-${month}-20`),
          ).resolves.not.toBeNull();
        }
        const { rows } = await database.pool.query<{ open: number }>(
          `SELECT count(*)::int AS open FROM ex_showroom_prices
            WHERE variant_id = 'nexon-creative-plus' AND state_code = 'TG' AND upper_inf(valid_during)`,
        );
        expect(rows[0]?.open).toBe(1);
      } finally {
        await (otherProcess as unknown as { pool: { end: () => Promise<void> } }).pool.end();
      }
    });

    it("reports an unknown variant or state as such, not as a database error", async () => {
      await expect(
        repository.publishExShowroomPrice({ ...newPrice, variantId: "no-such-car" }, anyAmount),
      ).rejects.toBeInstanceOf(VariantNotFoundError);
      await expect(
        repository.publishExShowroomPrice({ ...newPrice, stateCode: "KA" }, anyAmount),
      ).rejects.toBeInstanceOf(StateNotServedError);
    });
  });
});
