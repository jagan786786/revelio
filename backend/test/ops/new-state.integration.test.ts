import { afterAll, beforeAll, expect, it } from "vitest";

import { loadPlaces } from "../../src/ops/places.js";
import { createIntegrationApp, inDays } from "../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  await loadPlaces(api.pool);
});
afterAll(() => api.close());

const admin = (path: string, body: object) =>
  api.call<{ code: string; detail: string }>("admin-token", "POST", `/v1/admin/${path}`, body);
const priceInBhubaneswar = () =>
  api.call<{ code: string; fixed: { totalPaise: number }; location: object }>(
    "",
    "GET",
    "/v1/fair-price?variantId=thar-lx-4wd-at&pincode=751001&paymentMode=cash",
  );

it("a state that buyers can already choose gets its rates and prices from the admin pages alone", async () => {
  expect((await priceInBhubaneswar()).status).toBe(404);

  const odisha = { code: "OD", name: "Odisha", lowBps: 300, highBps: 500, source: "Test quotes" };
  const started = await admin("states", odisha);
  expect(started.status, JSON.stringify(started.body)).toBe(201);
  const again = await admin("states", odisha);
  expect(again.body.detail).toMatch(/We already have Odisha/);

  const rule = {
    jurisdiction: { level: "state", code: "OD" },
    conditions: {
      ...{ priceMinPaise: 0, priceMaxPaise: null, fuels: null, ownerType: null, paymentMode: null },
    },
    effectiveFrom: inDays(0),
    issuingAuthority: "Test Transport Department",
    sourceReference: "Test order",
  };
  for (const [component, charge] of [
    ["road_tax", { rateBps: 1000 }],
    ["registration", { amountPaise: 600_00 }],
  ] as const) {
    const added = await admin("tax-rules", { ...rule, component, charge });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
  }
  const price = await admin("ex-showroom-prices", {
    ...{ variantId: "thar-lx-4wd-at", stateCode: "OD", amountPaise: 15_00_000_00 },
    ...{ effectiveFrom: inDays(0), source: "Test price list", confirmUnusual: true },
  });
  expect(price.status, JSON.stringify(price.body)).toBe(201);

  const { status, body } = await priceInBhubaneswar();
  expect(status, JSON.stringify(body)).toBe(200);
  // 15,00,000 + 10% road tax + 600 + 1% TCS; no RTO is known for the pincode, and none is needed.
  expect(body.fixed.totalPaise).toBe(16_65_600_00);
  const states = await api.call<{ data: { code: string; carsPriced: number }[] }>(
    "",
    "GET",
    "/v1/states",
  );
  expect(states.body.data.find((state) => state.code === "OD")?.carsPriced).toBe(1);
});
