import { beforeAll, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const rupees = (amount: number) => amount * 100;

it("saves a check for a second car", async () => {
  const saved = await api.call("user-token", "PUT", "/v1/price-checks", {
    variantId: "thar-lx-4wd-at",
    pincode: "500084",
    ownerType: "individual_additional",
    payment: "cash",
    fairLowPaise: rupees(18_90_000),
    fairHighPaise: rupees(19_00_000),
  });
  expect(saved.status, JSON.stringify(saved.body)).toBeLessThan(300);
});
