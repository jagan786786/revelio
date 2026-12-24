import { findRuleProblems } from "../../../../src/features/fair-price/index.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { rupees } from "../../../../src/shared/utils/money.js";
import { createPool } from "../../../../src/shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../../src/shared/testing/database.js";
import {
  PriceVersionConflictError,
  StateNotServedError,
  VariantNotFoundError,
} from "../../../../src/features/price-management/errors/price.errors.js";
import { priceReader } from "../../../../src/testing/pricing.js";
import { PostgresPriceRecordRepository } from "../../../../src/features/price-management/repositories/price-record.pg-repository.js";

describe("PostgresPriceRecordRepository (real Postgres, migrated and seeded)", () => {
  let database: TestDatabase;
  let repository: PostgresPriceRecordRepository;

  /** A database for each test, so they pass alone and in any order. */
  beforeEach(async () => {
    database = await createTestDatabase();
    repository = new PostgresPriceRecordRepository(database.pool, findRuleProblems);
  });

  afterEach(async () => {
    await database.drop();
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
        priceReader(database.pool).findExShowroomPrice("creta-sx-o", "TG", "2026-12-31"),
      ).resolves.toMatchObject({ amount: rupees(16_18_000) });
      await expect(
        priceReader(database.pool).findExShowroomPrice("creta-sx-o", "TG", "2027-01-01"),
      ).resolves.toMatchObject({ amount: rupees(16_49_000) });
    });

    it("refuses a price that doesn't start after the current one", async () => {
      await repository.publishExShowroomPrice(newPrice, anyAmount);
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
      const url = database.url;
      const secondPool = createPool({ connectionString: url, max: 2 });
      const otherProcess = new PostgresPriceRecordRepository(secondPool, findRuleProblems);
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
            priceReader(database.pool).findExShowroomPrice(
              "nexon-creative-plus",
              "TG",
              `2028-${month}-20`,
            ),
          ).resolves.not.toBeNull();
        }
        const { rows } = await database.pool.query<{ open: number }>(
          `SELECT count(*)::int AS open FROM ex_showroom_prices
            WHERE variant_id = 'nexon-creative-plus' AND state_code = 'TG' AND upper_inf(valid_during)`,
        );
        expect(rows[0]?.open).toBe(1);
      } finally {
        await secondPool.end();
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
