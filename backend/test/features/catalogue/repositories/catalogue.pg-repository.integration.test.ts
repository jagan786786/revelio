import { findRuleProblems } from "../../../../src/features/fair-price/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresCatalogueRepository } from "../../../../src/features/catalogue/repositories/catalogue.pg-repository.js";
import { createPool } from "../../../../src/shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../../src/shared/testing/database.js";

describe("catalogue persistence", () => {
  let database: TestDatabase;
  let url: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    url = database.url;
  });
  afterAll(async () => {
    await database.drop();
  });

  const showroom = {
    id: "metro-motors-miyapur",
    brand: "Mahindra",
    name: "Metro Motors",
    address: "Plot 12, Miyapur X Roads",
    area: "Miyapur",
    pincode: "500049",
    latitude: null,
    longitude: null,
    phone: "+914023456789",
    whatsapp: null,
    email: null,
    website: null,
    openingHours: null,
    isActive: true,
  };

  it("catalogue: adds a showroom at its pincode's centre, once, even from two processes", async () => {
    const second = createPool({ connectionString: url });
    try {
      const [a, b] = await Promise.all([
        new PostgresCatalogueRepository(database.pool, findRuleProblems).createShowroom(
          showroom,
          "admin",
        ),
        new PostgresCatalogueRepository(second, findRuleProblems).createShowroom(showroom, "admin"),
      ]);
      const outcomes = [a, b].map((r) => (r.ok ? "created" : r.reason)).sort();
      expect(outcomes).toEqual(["created", "exists"]);
      const created = [a, b].find((r) => r.ok);
      expect(created?.ok && created.showroom.latitude).toBeCloseTo(17.4968);
    } finally {
      await second.end();
    }
    const catalogue = new PostgresCatalogueRepository(database.pool, findRuleProblems);
    expect(
      await catalogue.replaceShowroom({ ...showroom, isActive: false }, null, "admin"),
    ).toMatchObject({
      ok: true,
    });
    expect(
      await catalogue.createShowroom({ ...showroom, id: "x-1", pincode: "999999" }, "admin"),
    ).toEqual({
      ok: false,
      reason: "unknown_pincode",
    });
    const listed = (await catalogue.listShowrooms()).find((s) => s.id === showroom.id);
    expect(listed?.isActive).toBe(false);
  });

  it("catalogue: adds a car, creating its brand and model, and refuses a duplicate", async () => {
    const catalogue = new PostgresCatalogueRepository(database.pool, findRuleProblems);
    const car = {
      id: "roxx-mx1",
      brand: "Mahindra",
      model: "Thar Roxx",
      name: "MX1",
      fuel: "diesel",
      transmission: "manual",
    } as const;
    expect(await catalogue.createVariant(car, "admin")).toBe(true);
    expect(await catalogue.createVariant({ ...car, id: "roxx-mx1-again" }, "admin")).toBe(false);
  });
});
