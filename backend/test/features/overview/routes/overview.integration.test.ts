import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Named = {
  total: number;
  items: { id: string | number; name?: string; showroomId?: string }[];
};
type Overview = { oldestPendingAt: string | null } & Record<
  | "oldQuotes"
  | "hiddenQuotes"
  | "showroomsWithoutQuote"
  | "carsWithoutPrice"
  | "quotesToReview"
  | "casesWithoutRule"
  | "unreviewedRules",
  Named
>;
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const admin = <T = Record<string, unknown>>(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: object,
) => api.call<T>("admin-token", method, `/v1/admin${path}`, body);
const overview = async () => (await admin<Overview>("GET", "/overview")).body;

describe("admin home", () => {
  it("counts cars and showrooms that need something", async () => {
    const car = {
      brand: "Tata",
      model: "Safari",
      name: "Pure",
      fuel: "diesel",
      transmission: "manual",
    };
    const before = await overview();
    await admin("POST", "/variants", car);
    const after = await overview();
    expect(after.carsWithoutPrice.total).toBe(before.carsWithoutPrice.total + 1);
    expect(after.carsWithoutPrice.items.map((i) => i.id)).toContain("safari-pure");
  });

  it("lists what buyers can't rely on yet: quotes, rules, late notifications", async () => {
    const before = await overview();
    expect(before.casesWithoutRule.total).toBe(0);
    expect(before.oldestPendingAt).toBeNull();
    await api.pool.query(
      "UPDATE showroom_offers SET review = NULL WHERE showroom_id = 'city-motors'",
    );
    // A rule changed behind the API's back: the site can't price a car, so the home page says so.
    await api.pool.query(
      "UPDATE tax_rules SET withdrawn_at = now() WHERE component = 'registration'",
    );
    await api.pool.query(
      `INSERT INTO outbox_events (kind, payload, due_at) VALUES ('quote.published', '{}', now() - interval '1 hour')`,
    );
    const after = await overview();
    expect(after.quotesToReview.total).toBeGreaterThan(before.quotesToReview.total);
    expect(after.casesWithoutRule.total).toBeGreaterThan(0);
    expect(after.unreviewedRules.total).toBeGreaterThan(0);
    expect(after.oldestPendingAt).not.toBeNull();
  });
});
