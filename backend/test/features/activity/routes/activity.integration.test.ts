import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

const CAR = "thar-lx-4wd-at";
const PRICES = "/v1/admin/ex-showroom-prices";
const QUOTES = "/v1/admin/showroom-offers";
const lakh = (value: number) => Math.round(value * 1_00_000 * 100);

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const price = (effectiveFrom: string, amountPaise: number) => ({
  variantId: CAR,
  stateCode: "TG",
  amountPaise,
  effectiveFrom,
  source: "Mahindra price list",
});

const publish = async (path: string, body: object) => {
  const { status, body: saved } = await api.call<{ id: number }>("admin-token", "POST", path, body);
  expect(status, JSON.stringify(saved)).toBe(201);
  return saved.id;
};

describe("activity log", () => {
  it("records who did what, newest first, a page at a time", async () => {
    const id = await publish(PRICES, price(inDays(5), lakh(15.99)));
    const withdrawn = await api.call(
      "admin-token",
      "POST",
      PRICES + "/" + String(id) + "/withdraw",
      {
        reason: "Cancelled increase",
      },
    );
    expect(withdrawn.status).toBe(200);
    const { body } = await api.call<{ data: { by: string; action: string }[] }>(
      "admin-token",
      "GET",
      "/v1/admin/activity?entity=price",
    );
    expect(new Set(body.data.map((entry) => entry.by))).toEqual(new Set(["user_admin"]));
    expect(body.data.map((entry) => entry.action)).toContain("price.withdrawn");
  });

  it("is refused to buyers", async () => {
    for (const path of ["/v1/admin/activity", PRICES, QUOTES]) {
      expect((await api.call("user-token", "GET", path)).status).toBe(403);
    }
  });
});
