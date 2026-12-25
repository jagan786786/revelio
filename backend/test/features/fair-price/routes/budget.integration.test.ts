/** Cars within an on-road budget, and the pincode nearest to a point. */
import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

type Match = {
  variant: { id: string };
  onRoad: { lowPaise: number; highPaise: number };
  fit: "full" | "partial";
  priceFrom: string;
};
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});
const matches = async (budgetPaise: number) => {
  const query = `budgetPaise=${String(budgetPaise)}&pincode=500084`;
  const answer = await api.call<{ data: Match[]; asOf: string }>(
    "",
    "GET",
    `/v1/budget-matches?${query}`,
  );
  expect(answer.status, JSON.stringify(answer.body)).toBe(200);
  return answer.body;
};

describe("GET /v1/budget-matches", () => {
  it("has the same range as the car's own fair price, with its date", async () => {
    const { data, asOf } = await matches(10_00_00_000_00);
    expect(asOf).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(data.length).toBeGreaterThan(1);
    for (const match of data) {
      const path = `/v1/fair-price?variantId=${match.variant.id}&pincode=500084`;
      const own = await api.call<Pick<Match, "onRoad">>("", "GET", path);
      expect(match.onRoad).toEqual(own.body.onRoad);
      expect(match).toMatchObject({ fit: "full" });
      expect(match.priceFrom).toMatch(/^\d{4}-\d\d-\d\d$/);
    }
    const lows = data.map((match) => match.onRoad.lowPaise);
    expect(lows).toEqual([...lows].sort((a, b) => a - b));
  });

  it("marks a car that fits only at the low end of its range, and drops the dearer ones", async () => {
    const { data } = await matches(10_00_00_000_00);
    const cheapest = data[0];
    const { lowPaise = 0, highPaise = 0 } = cheapest?.onRoad ?? {};
    const fits = async (budget: number) =>
      (await matches(budget)).data.find((m) => m.variant.id === cheapest?.variant.id)?.fit;
    expect(await fits(highPaise)).toBe("full");
    expect(await fits(highPaise - 1)).toBe("partial");
    expect(await fits(lowPaise)).toBe("partial");
    expect((await matches(lowPaise - 1)).data).toEqual([]);
  });
});

describe("POST /v1/nearest-pincode", () => {
  const near = (latitude: number, longitude: number) =>
    api.call<{ nearest: { pincode: string } | null }>("", "POST", "/v1/nearest-pincode", {
      latitude,
      longitude,
    });

  it("finds the closest one we cover, or none", async () => {
    const { rows } = await api.pool.query<{ latitude: number; longitude: number }>(
      "SELECT latitude::float8, longitude::float8 FROM pincodes WHERE pincode = '500084'",
    );
    const { latitude = 0, longitude = 0 } = rows[0] ?? {};
    expect((await near(latitude, longitude)).body.nearest?.pincode).toBe("500084");
    expect((await near(28.61, 77.2)).body.nearest).toBeNull(); // Delhi
    expect((await near(51.5, 0)).status).toBe(400);
  });
});
