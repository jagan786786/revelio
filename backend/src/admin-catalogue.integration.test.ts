/** Admin home, cars, areas, showroom versions, quote age and importing quotes. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "./testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
});
afterAll(() => api.close());

type Named = {
  total: number;
  items: { id: string | number; name?: string; showroomId?: string }[];
};
type Overview = Record<
  "oldQuotes" | "hiddenQuotes" | "showroomsWithoutQuote" | "carsWithoutPrice",
  Named
>;
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const admin = <T = Record<string, unknown>>(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: object,
) => api.call<T>("admin-token", method, `/v1/admin${path}`, body);
const overview = async () => (await admin<Overview>("GET", "/overview")).body;
const CAR = "thar-lx-4wd-at";

describe("areas", () => {
  const place = { rtoCode: "TG-10", locality: "Secunderabad", latitude: 17.44, longitude: 78.5 };

  it("opens a new pincode for pricing at once, even if a buyer just tried it", async () => {
    const price = `/v1/fair-price?variantId=${CAR}&pincode=500003`;
    expect((await api.call("user-token", "GET", price)).status).toBe(404);
    expect((await admin("POST", "/pincodes", { pincode: "500003", ...place })).body.code).toBe(
      "unknown_rto",
    );
    const rto = { code: "TG-10", name: "Secunderabad", district: "Hyderabad" };
    expect((await admin("POST", "/rtos", rto)).body).toMatchObject({ stateCode: "TG" });
    expect((await admin("POST", "/pincodes", { pincode: "500003", ...place })).status).toBe(201);
    expect((await api.call("user-token", "GET", price)).status).toBe(200);
  });

  it("refuses a second copy and a state without tax rules", async () => {
    expect((await admin("POST", "/pincodes", { pincode: "500003", ...place })).status).toBe(409);
    const karnataka = { code: "KA-01", name: "Koramangala", district: "Bengaluru" };
    expect((await admin("POST", "/rtos", karnataka)).body.code).toBe("unknown_state");
  });
});

describe("cars", () => {
  type Car = { id: string; name: string; isActive: boolean; pricedIn: string[] };
  const cars = async () => (await admin<{ data: Car[] }>("GET", "/variants")).body.data;

  it("hides a car from buyers at once, on every process, and brings it back", async () => {
    const car = (await cars()).find(({ id }) => id === "creta-sx-o");
    expect(car?.pricedIn).toEqual(["TG"]);
    const price = "/v1/fair-price?variantId=creta-sx-o&pincode=500084";
    const status = async () => (await api.call("user-token", "GET", price)).status;
    const change = { name: "SX(O)", fuel: "petrol", transmission: "manual" };

    expect(await status()).toBe(200);
    await admin("PUT", "/variants/creta-sx-o", { ...change, isActive: false });
    expect(await status()).toBe(404);
    expect((await cars()).find(({ id }) => id === "creta-sx-o")?.isActive).toBe(false);
    await admin("PUT", "/variants/creta-sx-o", { ...change, isActive: true });
    expect(await status()).toBe(200);
  });

  it("explains an unknown car", async () => {
    const body = { name: "X1", fuel: "petrol", transmission: "manual", isActive: true };
    expect((await admin("PUT", "/variants/no-such-car", body)).status).toBe(404);
  });
});

describe("showrooms", () => {
  it("refuses a save based on an old version", async () => {
    type Showroom = { id: string; version: number };
    const list = await admin<{ data: Showroom[] }>("GET", "/showrooms");
    const found = list.body.data.find(({ id }) => id === "city-motors");
    const { id: _id, ...showroom } = found ?? { id: "", version: 0 };

    const first = await admin("PUT", "/showrooms/city-motors", { ...showroom, area: "Hitec City" });
    expect(first.body).toMatchObject({ version: showroom.version + 1 });
    const second = await admin("PUT", "/showrooms/city-motors", { ...showroom, area: "Old" });
    expect(second.body.code).toBe("showroom_changed");
    expect(second.status).toBe(409);
  });
});

describe("old quotes", () => {
  it("warns admins first, then hides the quote from buyers", async () => {
    const seen = async () => {
      const path = `/v1/showrooms?variantId=${CAR}&pincode=500084&radiusKm=50`;
      const { body } = await api.call<{ data?: unknown }>("user-token", "GET", path);
      return JSON.stringify(body).includes('"id":"lakshmi-motors"');
    };
    const collect = (days: number) =>
      api.pool.query(
        "UPDATE showroom_offers SET collected_on = $1 WHERE showroom_id = 'lakshmi-motors'",
        [inDays(-days)],
      );
    const listed = (part: Named) => part.items.some((i) => i.showroomId === "lakshmi-motors");

    await collect(40);
    expect(listed((await overview()).oldQuotes)).toBe(true);
    expect(await seen()).toBe(true);
    await collect(46);
    expect(listed((await overview()).hiddenQuotes)).toBe(true);
    expect(await seen()).toBe(false);
    await collect(1);
  });
});

describe("importing quotes", () => {
  const lakh = (value: number) => Math.round(value * 1_00_000 * 100);
  const row = (showroomId: string, exShowroom = 15.25, effectiveFrom = inDays(1)) => ({
    showroomId,
    variantId: CAR,
    effectiveFrom,
    collectedOn: inDays(0),
    source: "dealer_quote",
    charges: [
      { code: "ex_showroom", amountPaise: lakh(exShowroom) },
      { code: "road_tax", amountPaise: lakh(2.5925) },
      { code: "registration", amountPaise: 60_000 },
      { code: "insurance", amountPaise: lakh(0.45) },
    ],
  });
  type Report = { saved: boolean; rows: { ok: boolean; problem: string; unusual: boolean }[] };
  const send = async (offers: object[], save: boolean, confirmUnusual = false) =>
    (await admin<Report>("POST", "/imports/showroom-offers", { offers, save, confirmUnusual }))
      .body;
  const count = async () =>
    (await api.pool.query<{ n: number }>("SELECT count(*)::int AS n FROM showroom_offers")).rows[0]
      ?.n;

  it("reports every bad row and saves nothing", async () => {
    const before = await count();
    const report = await send(
      [
        row("deccan-auto"),
        { showroomId: "Bad Id" },
        row("no-such-showroom"),
        row("city-motors", 1.525),
        row("deccan-auto"), // the same showroom, car and date again
      ],
      true,
    );
    expect(report.saved).toBe(false);
    expect(report.rows.map((r) => r.ok)).toEqual([true, false, false, false, false]);
    expect(report.rows.map((r) => r.unusual)).toEqual([false, false, false, true, false]);
    expect(await count()).toBe(before);
  });

  it("a check saves nothing; saving saves them all", async () => {
    const before = (await count()) ?? 0;
    const offers = [row("deccan-auto"), row("city-motors")];
    expect(await send(offers, false)).toMatchObject({
      saved: false,
      rows: [{ ok: true }, { ok: true }],
    });
    expect(await count()).toBe(before);
    expect((await send(offers, true)).saved).toBe(true);
    expect(await count()).toBe(before + 2);
  });

  it("two imports at once, in opposite orders, never deadlock", async () => {
    const showrooms = ["deccan-auto", "city-motors", "metro-motors", "kukatpally-auto"];
    const [a, b] = await Promise.all([
      send(
        showrooms.map((id) => row(id, 15.25, inDays(20))),
        true,
      ),
      send(
        [...showrooms].reverse().map((id) => row(id, 15.25, inDays(21))),
        true,
      ),
    ]);
    // Either both fit (20th then 21st) or the later-dated one went first and the other is told so.
    expect(a.saved || b.saved).toBe(true);
  });
});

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
});
