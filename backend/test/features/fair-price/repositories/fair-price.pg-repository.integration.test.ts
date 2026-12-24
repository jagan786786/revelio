import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate } from "../../../../src/shared/database/migrator.js";
import { rupees } from "../../../../src/shared/utils/money.js";
import { createTestDatabase, type TestDatabase } from "../../../../src/shared/testing/database.js";
import { CachedFairPriceRepository } from "../../../../src/features/fair-price/repositories/fair-price.cached-repository.js";
import { PostgresFairPriceRepository } from "../../../../src/features/fair-price/repositories/fair-price.pg-repository.js";
import { FairPriceService } from "../../../../src/features/fair-price/services/fair-price.service.js";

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
});
