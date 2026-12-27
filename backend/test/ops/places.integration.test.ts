/** The real places of the states we open, and what a buyer there can and can't see. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadPlaces } from "../../src/ops/places.js";
import { retireDemo } from "../../src/ops/retire-demo.js";
import { createIntegrationApp } from "../../src/testing/integration-app.js";

type Api = Awaited<ReturnType<typeof createIntegrationApp>>;
type Place = {
  pincode: string;
  locality: string;
  district: string;
  stateCode: string;
  carsPriced: number;
};
let api: Api;
let added: number;
beforeAll(async () => {
  api = await createIntegrationApp();
  added = await loadPlaces(api.pool);
}, 60_000);
afterAll(() => api.close());

const search = async (q: string, state = "") =>
  (
    await api.call<{ data: Place[] }>(
      ...([
        "",
        "GET",
        `/v1/places?${new URLSearchParams({ q, ...(state && { state }) }).toString()}`,
      ] as const),
    )
  ).body.data;
const fairPrice = (pincode: string) =>
  api.call<{ code?: string; location?: { stateCode: string; rtoCode: string | null } }>(
    ...([
      "",
      "GET",
      `/v1/fair-price?variantId=thar-lx-4wd-at&pincode=${pincode}&ownerType=individual&paymentMode=cash`,
    ] as const),
  );

describe("the file of places", () => {
  it("fills ten states, and changes nothing the second time", async () => {
    expect(added).toBeGreaterThan(12_000);
    expect(await loadPlaces(api.pool)).toBe(0);
    const { data } = (
      await api.call<{ data: { code: string; carsPriced: number }[] }>("", "GET", "/v1/states")
    ).body;
    expect(data.map(({ code }) => code).sort()).toEqual([
      "AP",
      "DL",
      "GJ",
      "KA",
      "KL",
      "MH",
      "OD",
      "TG",
      "TN",
      "UP",
    ]);
    // Prices only where somebody has entered them.
    expect(data.filter(({ carsPriced }) => carsPriced > 0).map(({ code }) => code)).toEqual(["TG"]);
  });

  it("keeps the name, position and RTO that somebody had set", async () => {
    const { rows } = await api.pool.query(
      "SELECT locality, rto_code, district, latitude::float8 AS latitude FROM pincodes WHERE pincode = '500084'",
    );
    expect(rows).toEqual([
      { locality: "Kondapur", rto_code: "TG-07", district: "Ranga Reddy", latitude: 17.4645 },
    ]);
  });

  it("has every position inside its own state's part of the country", async () => {
    // South-west and north-east corners, a little generous.
    const boxes = [
      ...["AP,12.5,76.6,19.3,84.9", "DL,28.3,76.7,29.0,77.5", "GJ,20.0,68.0,24.9,74.6"],
      ...["KA,11.4,73.9,18.6,78.7", "KL,8.1,74.7,12.9,77.5", "MH,15.5,72.5,22.2,81.0"],
      ...["OD,17.7,81.3,22.7,87.6", "TN,8.0,76.1,13.7,80.5", "TG,15.7,77.1,20.0,81.9"],
      ...["UP,23.7,77.0,30.6,84.8"],
    ].map((line) => line.split(","));
    for (const [state, south, west, north, east] of boxes) {
      const { rows } = await api.pool.query(
        `SELECT pincode, latitude, longitude FROM pincodes
          WHERE state_code = $1 AND latitude IS NOT NULL
            AND NOT (latitude BETWEEN $2 AND $4 AND longitude BETWEEN $3 AND $5)`,
        [state, south, west, north, east],
      );
      expect(rows, state).toEqual([]);
    }
  });
});

describe("finding a place", () => {
  it.each([
    ["Bhubaneswar", "OD", "751001"],
    ["751001", "OD", "751001"],
    ["bangalore", "KA", "560001"],
    ["Kondapur", "TG", "500084"],
    ["Whitefield", "KA", "560066"],
    ["noida", "UP", "201301"],
  ])("%s", async (typed, stateCode, pincode) => {
    const found = await search(typed);
    expect(found.slice(0, 5).map((place) => place.pincode)).toContain(pincode);
    expect(found[0]?.stateCode).toBe(stateCode);
  });

  it("only in the state that was chosen, and never by a pattern", async () => {
    const found = await search("nagar", "DL");
    expect(found.length).toBeGreaterThan(0);
    expect(new Set(found.map(({ stateCode }) => stateCode))).toEqual(new Set(["DL"]));
    expect(await search("%%")).toEqual([]);
    expect(await search("__")).toEqual([]);
  });

  it("says what we know about one, and that we don't know another", async () => {
    const one = await api.call<Place>("", "GET", "/v1/places/751001");
    expect(one.body).toMatchObject({ locality: "Bhubaneswar", district: "Khordha", carsPriced: 0 });
    expect((await api.call("", "GET", "/v1/places/999999")).status).toBe(404);
  });

  it.each([
    ["Bhubaneswar", 20.27, 85.84, "OD"],
    ["Bengaluru", 12.97, 77.59, "KA"],
    ["Vijayawada", 16.51, 80.63, "AP"],
    ["Connaught Place", 28.63, 77.22, "DL"],
  ])("from a phone in %s", async (_name, latitude, longitude, stateCode) => {
    const { body } = await api.call<{ nearest: Place | null }>("", "POST", "/v1/nearest-pincode", {
      ...{ latitude, longitude },
    });
    expect(body.nearest?.stateCode).toBe(stateCode);
  });
});

describe("a place nobody has given an RTO", () => {
  it("has its state's prices", async () => {
    const { body, status } = await fairPrice("506001"); // Warangal
    expect(status).toBe(200);
    expect(body.location).toMatchObject({ stateCode: "TG", rtoCode: null });
  });

  it("has none in a state without prices, and says so", async () => {
    expect(await fairPrice("751001")).toMatchObject({
      status: 404,
      body: { code: "price_not_available" },
    });
  });

  it("isn't guessed when an RTO of the state charges something else", async () => {
    const { rows } = await api.pool.query<{ id: number }>(
      `INSERT INTO tax_rules (jurisdiction_level, jurisdiction_code, component, formula, amount_paise,
                              valid_during, source_reference)
       VALUES ('rto', 'TG-09', 'registration', 'fixed', 90000, daterange('2026-01-01', NULL), 'x')
       RETURNING id`,
    );
    expect(await fairPrice("506001")).toMatchObject({
      status: 422,
      body: { code: "rto_not_known" },
    });
    expect((await fairPrice("500084")).status).toBe(200);
    await api.pool.query("UPDATE tax_rules SET withdrawn_at = now() WHERE id = $1", [rows[0]?.id]);
  });

  it("gets one on the Areas page, but only one of its own state", async () => {
    const pincode = { locality: "Hanamkonda", latitude: 18.0, longitude: 79.56 };
    const wrong = await api.call<{ code: string }>("admin-token", "POST", "/v1/admin/pincodes", {
      ...{ ...pincode, pincode: "751001", rtoCode: "TG-07" },
    });
    expect(wrong).toMatchObject({ status: 422, body: { code: "rto_in_other_state" } });
    const right = { ...pincode, pincode: "506001", rtoCode: "TG-07" };
    expect((await api.call("admin-token", "POST", "/v1/admin/pincodes", right)).status).toBe(201);
    const { rows } = await api.pool.query("SELECT rto_code FROM pincodes WHERE pincode = '506001'");
    expect(rows).toEqual([{ rto_code: "TG-07" }]);
    expect((await api.call("admin-token", "POST", "/v1/admin/pincodes", right)).status).toBe(409);
  });
});

it("a showroom across the state's border isn't compared: its road tax is another one", async () => {
  const compare = async () =>
    (
      await api.call<{ showrooms?: unknown[]; offers?: unknown[]; total: number }>(
        ...([
          "",
          "GET",
          "/v1/showrooms?variantId=thar-lx-4wd-at&pincode=500084&ownerType=individual&paymentMode=cash&radiusKm=20",
        ] as const),
      )
    ).body.total;
  const before = await compare();
  expect(before).toBeGreaterThan(1);
  // As if the border ran between them.
  await api.pool.query("INSERT INTO rtos VALUES ('AP-02', 'AP', 'Anantapur', 'Anantapur')");
  await api.pool.query("UPDATE pincodes SET rto_code = 'AP-02' WHERE pincode = '515001'");
  await api.pool.query("UPDATE showrooms SET pincode = '515001' WHERE id = 'deccan-auto'");
  expect(await compare()).toBe(before - 1);
});

it("the old demo is taken down, not deleted, and leaves alone what staff entered", async () => {
  await api.pool.query(
    `INSERT INTO ex_showroom_prices (variant_id, state_code, amount_paise, valid_during, source, created_by)
     VALUES ('creta-sx-o', 'KA', 160000000, daterange('2026-01-01', NULL), 'Hyundai price list', 'user_admin')`,
  );
  const count = async (table: string) => {
    const sql = { offers: "SELECT 1 FROM showroom_offers", showrooms: "SELECT 1 FROM showrooms" }[
      table
    ];
    return (await api.pool.query(sql ?? "")).rowCount;
  };
  const before = [await count("offers"), await count("showrooms")];
  expect(await retireDemo(api.pool)).toMatchObject({ prices: 4, showrooms: 6, cars: 3 });
  expect([await count("offers"), await count("showrooms")]).toEqual(before);
  const { data } = (await api.call<{ data: { id: string }[] }>("", "GET", "/v1/variants")).body;
  expect(data.map(({ id }) => id)).toEqual(["creta-sx-o"]);
  expect(await retireDemo(api.pool)).toEqual({ quotes: 0, prices: 0, showrooms: 0, cars: 0 });
});
