import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresPriceCheckRepository } from "../../../../src/features/price-checks/repositories/price-check.pg-repository.js";
import { createPool } from "../../../../src/shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../../src/shared/testing/database.js";

describe("price-checks persistence", () => {
  let database: TestDatabase;
  let url: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    url = database.url;
  });
  afterAll(async () => {
    await database.drop();
  });

  it("price checks: the same inputs from two processes make one row", async () => {
    const check = {
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      ownerType: "individual",
      payment: "loan",
      fairLowPaise: 18_20_000_00,
      fairHighPaise: 18_60_000_00,
    } as const;
    const second = createPool({ connectionString: url });
    try {
      await Promise.all([
        new PostgresPriceCheckRepository(database.pool).save("user_hist", check),
        new PostgresPriceCheckRepository(second).save("user_hist", {
          ...check,
          fairLowPaise: 18_00_000_00,
        }),
      ]);
    } finally {
      await second.end();
    }
    const repo = new PostgresPriceCheckRepository(database.pool);
    const history = await repo.list("user_hist", 50);
    expect(history).toHaveLength(1);
    expect(history[0]?.variantName).toMatch(/Thar/);
    expect(await repo.save("user_hist", { ...check, variantId: "no-such-car" })).toBeNull();
  });

  it("price history: clearing hides rows without removing them; checking again brings one back", async () => {
    const repo = new PostgresPriceCheckRepository(database.pool);
    const check = {
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      ownerType: "company",
      payment: "cash",
      fairLowPaise: 100,
      fairHighPaise: 200,
    } as const;
    await repo.save("user_clear", check);
    expect(await repo.clear("user_clear")).toBe(1);
    expect(await repo.list("user_clear", 10)).toEqual([]);
    const kept = await database.pool.query(
      "SELECT 1 FROM price_checks WHERE user_id = 'user_clear'",
    );
    expect(kept.rowCount).toBe(1);
    await repo.save("user_clear", { ...check, fairLowPaise: 150 });
    const back = await repo.list("user_clear", 10);
    expect(back.map((c) => c.fairLowPaise)).toEqual([150]);
  });
});
