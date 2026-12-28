/** What the buyer website is made of: every car, showrooms near by, and one showroom's prices. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../src/testing/integration-app.js";
import { quoteForBuyerKind } from "../../../src/features/showrooms/testing/quote-body.js";

const THAR = "thar-lx-4wd-at";
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
});
afterAll(() => api.close());

type Range = { lowPaise: number; highPaise: number };
type Car = {
  variant: { id: string; model: string };
  exShowroomPaise: number;
  onRoad: Range;
  details: { seats: number | null; mileage: number | null } | null;
};
const get = async <T>(path: string) => (await api.call<T>("", "GET", path)).body;
const cars = async (query = "") =>
  (await get<{ data: Car[] }>(`/v1/cars?pincode=500084${query}`)).data;

describe("GET /v1/cars", () => {
  it("has every car with a price, cheapest first, as /v1/fair-price prices it", async () => {
    const list = await cars();
    expect(list.map((car) => car.variant.model).sort()).toEqual([
      "Creta",
      "Nexon",
      "Nexon EV",
      "Thar",
    ]);
    const lows = list.map((car) => car.onRoad.lowPaise);
    expect(lows).toEqual([...lows].sort((a, b) => a - b));
    for (const car of list) {
      const one = await get<{ onRoad: Range }>(
        `/v1/fair-price?variantId=${car.variant.id}&pincode=500084`,
      );
      expect(car.onRoad).toEqual(one.onRoad);
    }
  });

  it("prices them for the kind of buyer asked for", async () => {
    const [first] = await cars();
    const [company] = await cars("&ownerType=company");
    expect(company?.onRoad.lowPaise).toBeGreaterThan(first?.onRoad.lowPaise ?? Infinity);
  });
});

describe("car details", () => {
  const details = {
    ...{ bodyType: "suv", seats: 4, bootLitres: 200, engineCc: 2184, powerBhp: 130 },
    ...{ mileage: 15.2, rangeKm: null, airbags: 6, source: "Test brochure" },
  };
  const car = { name: "LX 4WD AT", fuel: "diesel", transmission: "automatic", isActive: true };
  const save = (body: object) =>
    api.call<{ code: string }>("admin-token", "PUT", `/v1/admin/variants/${THAR}`, body);
  const thar = async () => (await cars()).find(({ variant }) => variant.id === THAR);

  it("are unknown until staff fill them in, and stay when a later save leaves them out", async () => {
    expect((await thar())?.details).toBeNull();
    expect((await save({ ...car, details })).status).toBe(200);
    expect((await thar())?.details).toEqual(details);
    expect((await save(car)).status).toBe(200);
    expect((await thar())?.details).toEqual(details);

    const listed = await api.call<{ data: { id: string; details: object | null }[] }>(
      ...(["admin-token", "GET", "/v1/admin/variants"] as const),
    );
    expect(listed.body.data.find(({ id }) => id === THAR)?.details).toEqual(details);
  });

  it("can come with an uploaded car, and be corrected by uploading it again", async () => {
    const row = { id: "test-swift", brand: "Maruti Suzuki", model: "Swift", name: "LXi" };
    const upload = (seats: number) =>
      api.call<object>("admin-token", "POST", "/v1/admin/imports/cars", {
        rows: [
          { ...row, fuel: "petrol", transmission: "manual", details: { seats, source: "Test" } },
        ],
        save: true,
      });
    for (const seats of [4, 5]) {
      const { status, body } = await upload(seats);
      expect(status, JSON.stringify(body)).toBe(200);
      const listed = await api.call<{ data: { id: string; details: { seats: number } }[] }>(
        ...(["admin-token", "GET", "/v1/admin/variants"] as const),
      );
      expect(listed.body.data.find(({ id }) => id === row.id)?.details.seats).toBe(seats);
    }
  });

  it("refuses what can't be right, and details without a source", async () => {
    for (const wrong of [{ seats: 40 }, { mileage: 15.234 }, { source: "" }]) {
      expect((await save({ ...car, details: { ...details, ...wrong } })).status).toBe(400);
    }
  });
});

describe("showrooms", () => {
  type Nearby = { showroom: { id: string }; distanceKm: number; variantIds: string[] };
  type Prices = {
    distanceKm: number;
    data: {
      offer: { variantId: string; ownerType: string };
      adjustment: object | null;
      pricing: { payablePaise: number };
      fair: Range;
    }[];
  };
  const prices = (query = "") =>
    get<Prices>(`/v1/showrooms/deccan-auto/prices?pincode=500084${query}`);

  it("are listed near a pincode, the nearest first, with the cars they have a quote for", async () => {
    const { data } = await get<{ data: Nearby[] }>("/v1/nearby-showrooms?pincode=500084");
    const distances = data.map((entry) => entry.distanceKm);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(data.find(({ showroom }) => showroom.id === "deccan-auto")?.variantIds).toContain(THAR);
    const close = await get<{ data: Nearby[] }>("/v1/nearby-showrooms?pincode=500084&radiusKm=1");
    expect(close.data.length).toBeLessThan(data.length);
  });

  it("show the same price on their own page as in the comparison, for every kind of buyer", async () => {
    await api.call("admin-token", "POST", "/v1/admin/showroom-offers", {
      ...quoteForBuyerKind("company"),
    });
    for (const ownerType of ["individual", "individual_additional", "company"]) {
      const page = await prices(`&ownerType=${ownerType}`);
      const quote = page.data.find(({ offer }) => offer.variantId === THAR);
      const board = await get<{
        fair: { onRoadLowPaise: number };
        showrooms: { showroom: { id: string }; distanceKm: number; pricing: object }[];
      }>(`/v1/showrooms?variantId=${THAR}&pincode=500084&ownerType=${ownerType}`);
      const row = board.showrooms.find(({ showroom }) => showroom.id === "deccan-auto");
      expect(quote?.pricing).toEqual(row?.pricing);
      expect(page.distanceKm).toBe(row?.distanceKm);
      expect(quote?.fair.lowPaise).toBe(board.fair.onRoadLowPaise);
    }
  });

  it("have no price for a buyer in another state, and aren't near one", async () => {
    await api.pool.query(`INSERT INTO states (code, name) VALUES ('KA', 'Karnataka')
                          ON CONFLICT DO NOTHING`);
    await api.pool.query(
      `INSERT INTO pincodes (pincode, locality, district, state_code, latitude, longitude)
       VALUES ('585401', 'Bidar', 'Bidar', 'KA', 17.46, 78.36) ON CONFLICT DO NOTHING`,
    );
    const page = await get<Prices>("/v1/showrooms/deccan-auto/prices?pincode=585401");
    expect(page.data).toEqual([]);
    const near = await get<{ data: Nearby[] }>("/v1/nearby-showrooms?pincode=585401");
    expect(near.data).toEqual([]);
  });

  it("answer 404 for one we don't know", async () => {
    const missing = await api.call("", "GET", "/v1/showrooms/nobody/prices?pincode=500084");
    expect(missing.status).toBe(404);
  });
});
