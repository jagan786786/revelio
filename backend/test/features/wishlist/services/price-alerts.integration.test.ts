/** The shortlist and its alerts, from a published quote to the buyer's notification. */
import { beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

const CAR = "thar-lx-4wd-at";
type Item = { variantId: string; pincode: string; priceAlerts: boolean; lowestPaise: number };
type Told = { kind: string; title: string; body: string; link: string };

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const put = (over: object = {}, token = "user-token", variantId = CAR) =>
  api.call<Item & { code?: string }>(token, "PUT", `/v1/wishlist/${variantId}`, {
    ...{ pincode: "500084", ownerType: "individual", paymentMode: "cash", priceAlerts: true },
    ...over,
  });
const list = async (token = "user-token") =>
  (await api.call<{ data: Item[] }>(token, "GET", "/v1/wishlist")).body.data;
const settle = async () => {
  api.outbox.wake();
  await api.outbox.idle();
  api.outbox.wake(); // what the first round stored
  await api.outbox.idle();
};
const told = async (token = "user-token") =>
  (await api.call<{ data: Told[] }>(token, "GET", "/v1/notifications")).body.data;

/** A new complete quote of `showroomId`, `difference` paise above its fixed charges. */
const publish = async (showroomId: string, exShowroomPaise: number) => {
  const charges = {
    ex_showroom: exShowroomPaise,
    ...{ road_tax: 2_74_500_00, road_safety_cess: 5_000_00, registration: 600_00 },
    ...{ hsrp: 1_100_00, smart_card: 200_00, tcs: 15_250_00, insurance: 60_000_00 },
  };
  const saved = await api.call<{ id: number }>("admin-token", "POST", "/v1/admin/showroom-offers", {
    ...{ showroomId, variantId: CAR, effectiveFrom: inDays(0), collectedOn: inDays(0) },
    ...{ source: "dealer_quote", confirmUnusual: true },
    charges: Object.entries(charges).map(([code, amountPaise]) => ({ code, amountPaise })),
  });
  expect(saved.status, JSON.stringify(saved.body)).toBe(201);
  await api.approve(saved.body.id);
  await settle();
  return saved.body.id;
};
const repeatEvents = async () => {
  await api.pool.query("UPDATE outbox_events SET delivered_at = NULL, next_attempt_at = now()");
  await settle();
};

describe("the shortlist", () => {
  it("has a car once for a pincode, also when it is tapped twice at once", async () => {
    await Promise.all([put(), put(), put({ priceAlerts: false })]);
    await put({ pincode: "500081" });
    expect((await list()).map((item) => item.pincode).sort()).toEqual(["500081", "500084"]);
    expect(await list("other-token")).toEqual([]);
  });

  it("is off alerts unless asked, can be emptied twice, and comes back clean", async () => {
    expect((await put({ priceAlerts: undefined })).body.priceAlerts).toBe(false);
    const path = `/v1/wishlist/${CAR}?pincode=500084`;
    expect((await api.call("user-token", "DELETE", path)).status).toBe(204);
    expect((await api.call("user-token", "DELETE", path)).status).toBe(204);
    expect(await list()).toEqual([]);
    expect((await put({ priceAlerts: false })).status).toBe(200);
    expect(await list()).toHaveLength(1);
  });

  it("refuses a car or place we don't know", async () => {
    expect((await put({}, "user-token", "nothing")).body.code).toBe("unknown_car_or_pincode");
    expect((await put({ pincode: "999999" })).status).toBe(404);
  });
});

describe("alerts for a lower price", () => {
  it("tells of a lower one, once, with a link to that very quote", async () => {
    const lowest = (await put()).body.lowestPaise;
    const id = await publish("deccan-auto", 14_00_000_00);
    const expected = 14_00_000_00 + 3_56_650_00;
    expect(lowest).toBeGreaterThan(expected);
    await repeatEvents();
    const all = await told();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ kind: "lower_price" });
    expect(all[0]?.body).toContain("₹17,56,650");
    expect(all[0]?.link).toContain(`&offer=${String(id)}`);
    expect((await list())[0]?.lowestPaise).toBe(expected);
  });

  it("not of a higher one, nor of one that leaves charges out", async () => {
    await put();
    await publish("deccan-auto", 18_00_000_00);
    expect(await told()).toEqual([]);
    const { rows } = await api.pool.query<{ id: number }>(
      `INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, source, collected_on, created_by)
       SELECT id, $1, daterange($2::date, NULL), 'dealer_quote', $2, 'user_x' FROM showrooms
        WHERE id NOT IN (SELECT showroom_id FROM showroom_offers WHERE variant_id = $1) LIMIT 1
       RETURNING id`,
      [CAR, inDays(0)],
    );
    if (rows[0]) await api.approve(rows[0].id);
    await settle();
    expect(await told()).toEqual([]);
  });

  it("not with alerts off for the car, off in the settings, or for a car taken off", async () => {
    await put({ priceAlerts: false });
    await put({}, "other-token");
    const settings = { priceDrops: false, enquiryUpdates: true };
    await api.pool.query(
      `INSERT INTO notification_preferences (user_id, price_drops) VALUES ('user_other', $1)`,
      [settings.priceDrops],
    );
    await put({}, "support-token");
    await api.call("support-token", "DELETE", `/v1/wishlist/${CAR}?pincode=500084`);
    await publish("deccan-auto", 14_00_000_00);
    for (const token of ["user-token", "other-token", "support-token"]) {
      expect(await told(token)).toEqual([]);
    }
  });

  it("is one notification for a buyer who would also hear of it as a new quote", async () => {
    await put();
    await api.call("user-token", "PUT", "/v1/price-checks", {
      ...{ variantId: CAR, pincode: "500084", ownerType: "individual", payment: "cash" },
      ...{ fairLowPaise: 100, fairHighPaise: 200 },
    });
    await publish("deccan-auto", 14_00_000_00);
    await repeatEvents();
    expect((await told()).map((n) => n.kind)).toEqual(["lower_price"]);
  });
});
