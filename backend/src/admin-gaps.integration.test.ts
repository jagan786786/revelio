/** Road tax by kind of buyer, new rules and states, imports, contact log and retention. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "./testing/integration-app.js";

type Problem = { code: string; detail: string };
type Report = { saved: boolean; rows: { ok: boolean; problem: string | null; unusual: boolean }[] };
type Price = Problem & { fixed: { lines: { component: string; amountPaise: number }[] } };

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp({ ENQUIRY_KEEP_DAYS: "90" });
});
afterAll(() => api.close());

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const post = <T = Problem & { id: number }>(path: string, body: object = {}) =>
  api.call<T>("admin-token", "POST", `/v1/admin/${path}`, body);
const rupees = (amount: number) => amount * 100;
const priceFor = async (query: string) =>
  (await api.call<Price>("user-token", "GET", `/v1/fair-price?${query}`)).body;
const roadTax = async (query: string) =>
  (await priceFor(query)).fixed.lines.find((line) => line.component === "road_tax")?.amountPaise;

const THAR = "variantId=thar-lx-4wd-at&pincode=500084";
const usual = { priceMinPaise: 0, priceMaxPaise: null, fuels: null };

describe("road tax (G.O.Ms. No. 53)", () => {
  it("charges a second car and a company more than a first car", async () => {
    expect(await roadTax(THAR)).toBe(rupees(2_74_500)); // 18% of ₹15,25,000
    expect(await roadTax(`${THAR}&ownerType=individual_additional`)).toBe(rupees(3_05_000)); // 20%
    expect(await roadTax(`${THAR}&ownerType=company`)).toBe(rupees(3_05_000));
  });

  it("has one rule for every price and buyer: no gap, no overlap", async () => {
    const { rows } = await api.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n
         FROM unnest(ARRAY[1, 499999, 500000, 999999, 1000000, 1999999, 2000000, 4999999, 5000000, 90000000]) AS price
        CROSS JOIN unnest(enum_range(NULL::owner_type)) AS buyer
        WHERE 1 <> (SELECT count(*) FROM tax_rules t
                     WHERE t.component = 'road_tax' AND t.withdrawn_at IS NULL AND t.fuels IS NULL
                       AND t.owner_type = buyer
                       AND int8range(t.price_min_paise, t.price_max_paise) @> price::bigint * 100)`,
    );
    expect(rows[0]?.n).toBe(0);
  });

  it("shows buyers the rules prices are worked out from, without signing in", async () => {
    const { body } = await api.call<{ rules: { component: string }[]; insurance: object }>(
      "",
      "GET",
      "/v1/tax-rules?stateCode=TG",
    );
    expect(body.rules.filter((rule) => rule.component === "road_tax")).toHaveLength(16);
    expect(body.insurance).toMatchObject({ lowBps: 249, highBps: 289 });
  });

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
});

describe("adding rules and states", () => {
  const hybrid = {
    jurisdiction: { level: "state", code: "TG" },
    component: "road_tax",
    conditions: { ...usual, fuels: ["diesel"], ownerType: "individual", paymentMode: null },
    charge: { rateBps: 900 },
    effectiveFrom: inDays(0),
    sourceReference: "Test waiver",
  };

  it("refuses a rule that clashes, adds it as an exception, and takes it back", async () => {
    const refused = await post("tax-rules", hybrid);
    expect(refused.body.code).toBe("rule_overlap");

    const added = await post("tax-rules", { ...hybrid, isException: true });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    expect(await roadTax(THAR)).toBe(rupees(1_37_250)); // 9%

    expect((await post(`tax-rules/${added.body.id}/undo`)).status).toBe(200);
    expect(await roadTax(THAR)).toBe(rupees(2_74_500));
  });

  it("lets one of two clashing rules added at the same moment win", async () => {
    const parking = {
      ...hybrid,
      component: "hypothecation",
      charge: { amountPaise: rupees(100) },
      conditions: { ...usual, ownerType: null, paymentMode: "cash" },
    };
    const both = await Promise.all([post("tax-rules", parking), post("tax-rules", parking)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it("opens a state end to end without a release", async () => {
    const state = { code: "KA", name: "Karnataka", lowBps: 250, highBps: 300, source: "Test band" };
    expect((await post("states", state)).status).toBe(201);
    expect((await post("states", state)).status).toBe(409);
    expect(
      (await post("rtos", { code: "KA-01", name: "Koramangala", district: "Bengaluru" })).status,
    ).toBe(201);
    const pincode = { pincode: "560034", rtoCode: "KA-01", locality: "Koramangala" };
    await post("pincodes", { ...pincode, latitude: 12.93, longitude: 77.62 });
    await post("ex-showroom-prices", {
      variantId: "thar-lx-4wd-at",
      stateCode: "KA",
      amountPaise: rupees(15_40_000),
      effectiveFrom: inDays(0),
      source: "Price list",
      confirmUnusual: true,
    });
    const place = "variantId=thar-lx-4wd-at&pincode=560034";
    expect((await priceFor(place)).code).toBe("rule_not_available");

    for (const [component, charge] of [
      ["road_tax", { rateBps: 1_700 }],
      ["registration", { amountPaise: rupees(600) }],
    ] as const) {
      const rule = { ...hybrid, component, charge, jurisdiction: { level: "state", code: "KA" } };
      const added = await post("tax-rules", { ...rule, conditions: usual });
      expect(added.status, JSON.stringify(added.body)).toBe(201);
    }
    expect(await roadTax(place)).toBe(rupees(2_61_800));
  });
});

describe("prices that need a second look", () => {
  const car = {
    brand: "Kia",
    model: "Seltos",
    name: "HTX",
    fuel: "petrol",
    transmission: "manual",
  };
  const price = { stateCode: "TG", source: "Kia price list", effectiveFrom: inDays(0) };

  it("asks about a car's first price, and about a start in the past", async () => {
    await post("variants", car);
    const first = { ...price, variantId: "seltos-htx", amountPaise: rupees(15_00_000) };
    const asked = await post("ex-showroom-prices", first);
    expect(asked.body.code).toBe("unusual_amount");
    expect(asked.body.detail).toContain("first price");
    expect((await post("ex-showroom-prices", { ...first, confirmUnusual: true })).status).toBe(201);

    const past = { ...price, variantId: "creta-sx-o", amountPaise: rupees(16_30_000) };
    const backdated = await post("ex-showroom-prices", { ...past, effectiveFrom: inDays(-20) });
    expect(backdated.body.detail).toContain("in the past");
  });
});

describe("imports", () => {
  const cars = [
    { brand: "Kia", model: "Sonet", name: "HTK", fuel: "petrol", transmission: "manual" },
    { brand: "Kia", model: "Sonet", name: "HTX", fuel: "diesel", transmission: "automatic" },
  ];

  it("checks every row, and saves all of them or none", async () => {
    const wrong = [cars[0], { ...cars[1], fuel: "coal" }, cars[0]];
    const checked = await post<Report>("imports/cars", { rows: wrong, save: true });
    expect(checked.body.saved).toBe(false);
    expect(checked.body.rows.map((row) => row.ok)).toEqual([true, false, false]);
    expect(checked.body.rows[1]?.problem).toContain("fuel");
    expect(checked.body.rows[2]?.problem).toContain("already exists");

    const dryRun = await post<Report>("imports/cars", { rows: cars, save: false });
    expect(dryRun.body.rows.every((row) => row.ok)).toBe(true);
    // Nothing was kept by either, so the same rows can still be saved.
    expect((await post<Report>("imports/cars", { rows: cars, save: true })).body.saved).toBe(true);
  });

  it("saves pincodes and showrooms", async () => {
    const pincode = { pincode: "500003", rtoCode: "TG-09", locality: "Secunderabad" };
    const rows = [{ ...pincode, latitude: 17.44, longitude: 78.5 }];
    expect((await post<Report>("imports/pincodes", { rows, save: true })).body.saved).toBe(true);

    const showroom = { brand: "Kia", name: "Kia Central", address: "1 SP Road", area: "SP Road" };
    const showrooms = [
      { ...showroom, pincode: "500003", phone: "04023456789" },
      { ...showroom, name: "Nowhere Kia", pincode: "999999", phone: "04023456789" },
    ];
    const report = await post<Report>("imports/showrooms", { rows: showrooms, save: true });
    expect(report.body.rows.map((row) => row.ok)).toEqual([true, false]);
    const saved = await post<Report>("imports/showrooms", { rows: [showrooms[0]], save: true });
    expect(saved.body.saved).toBe(true);
  });

  it("asks about odd prices, and saves them once confirmed", async () => {
    const row = { stateCode: "TG", effectiveFrom: inDays(0), source: "Kia price list" };
    const rows = [
      { ...row, variantId: "sonet-htk", amountPaise: rupees(9_50_000) },
      { ...row, variantId: "sonet-htx", amountPaise: rupees(1_35_000) },
    ];
    const asked = await post<Report>("imports/ex-showroom-prices", { rows, save: true });
    expect(asked.body.saved).toBe(false);
    expect(asked.body.rows.map((r) => r.unusual)).toEqual([false, true]);
    const confirmed = { rows, save: true, confirmUnusual: true };
    const saved = await post<Report>("imports/ex-showroom-prices", confirmed);
    expect(saved.body.saved).toBe(true);
  });
});

describe("buyers' details", () => {
  const send = async (key: string) =>
    (
      await api.app.inject({
        method: "POST",
        url: "/v1/enquiries",
        headers: { authorization: "Bearer user-token", "idempotency-key": key },
        payload: {
          showroomId: "metro-motors",
          variantId: "thar-lx-4wd-at",
          buyerName: "Priya",
          phone: "9849012345",
          preferredContact: "call",
          message: "Call after 6",
          consent: true,
        },
      })
    ).json<{ enquiry: { id: string } }>().enquiry.id;

  it("shows a number only when asked for, and logs who asked", async () => {
    const id = await send("11111111-1111-4111-8111-111111111111");
    const inbox = await api.call<{ data: { phone: string }[] }>(
      "support-token",
      "GET",
      "/v1/admin/enquiries",
    );
    expect(inbox.body.data[0]?.phone).toBe("+91••••••2345");

    const path = `/v1/admin/enquiries/${id}/contact`;
    expect((await api.call("editor-token", "POST", path)).status).toBe(403);
    expect((await api.call("support-token", "POST", path)).body).toEqual({
      phone: "+919849012345",
    });
    const { rows } = await api.pool.query(
      `SELECT created_by FROM admin_activity WHERE action = 'enquiry.contact_viewed'`,
    );
    expect(rows).toEqual([{ created_by: "user_support" }]);
  });

  it("blanks only enquiries closed longer ago than the limit, with their notes", async () => {
    const [old, recent, open] = [
      await send("22222222-2222-4222-8222-222222222222"),
      await send("33333333-3333-4333-8333-333333333333"),
      await send("44444444-4444-4444-8444-444444444444"),
    ];
    await post(`enquiries/${old}/notes`, { body: "Rang twice" });
    await api.pool.query(
      `UPDATE enquiries SET status = 'closed', status_changed_at = now() - make_interval(days =>
              CASE WHEN id = $1 THEN 91 ELSE 89 END) WHERE id IN ($1, $2)`,
      [old, recent],
    );
    await api.pool.query(
      `UPDATE enquiries SET created_at = now() - interval '200 days' WHERE id = $1`,
      [open],
    );
    expect(await api.blankOldEnquiries()).toBe(1);
    expect(await api.blankOldEnquiries()).toBe(0);
    const { rows } = await api.pool.query(
      `SELECT e.id, e.phone, n.body FROM enquiries e LEFT JOIN enquiry_notes n ON n.enquiry_id = e.id
        WHERE e.phone IS NULL`,
    );
    expect(rows).toEqual([{ id: old, phone: null, body: null }]);
  });
});
