/** Road tax by kind of buyer, new rules and states, imports, contact log and retention. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresEnquiryRepository } from "./features/enquiries/index.js";
import { createIntegrationApp, inDays } from "./testing/integration-app.js";

type Problem = { code: string; detail: string };
type Report = { saved: boolean; rows: { ok: boolean; problem: string | null; unusual: boolean }[] };
type Shown = { component: string; isException: boolean };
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

  it("follows the order's rates at both ends of every slab, for each kind of buyer", async () => {
    // [ex-showroom, first car, second car, company], in basis points.
    const expected: [number, number, number, number][] = [
      [1_00_000, 1300, 1500, 1500],
      [4_99_999, 1300, 1500, 1500],
      [5_00_000, 1400, 1600, 1600],
      [9_99_999, 1400, 1600, 1600],
      [10_00_000, 1800, 2000, 2000],
      [19_99_999, 1800, 2000, 2000],
      [20_00_000, 2000, 2200, 2200],
      [49_99_999, 2000, 2200, 2200],
      [50_00_000, 2100, 2300, 2500], // the order is silent on exactly 50 lakh; priced as above
      [60_00_000, 2100, 2300, 2500],
    ];
    for (const [price, ...rates] of expected) {
      // One row per live rule, so a gap or an overlap changes the list too.
      const { rows } = await api.pool.query<{ rate: number }>(
        `SELECT rate_bps AS rate FROM tax_rules
          WHERE jurisdiction_code = 'TG' AND component = 'road_tax' AND fuels IS NULL
            AND withdrawn_at IS NULL AND int8range(price_min_paise, price_max_paise) @> $1::bigint
          ORDER BY CASE owner_type WHEN 'individual' THEN 1 WHEN 'individual_additional' THEN 2
                                   ELSE 3 END`,
        [rupees(price)],
      );
      expect([price, ...rows.map((row) => row.rate)]).toEqual([price, ...rates]);
    }
  });

  it("prices a 60 lakh car for each kind of buyer", async () => {
    const car = { brand: "Kia", model: "Carnival", name: "Limousine", fuel: "diesel" };
    await post("variants", { ...car, transmission: "automatic" });
    await post("ex-showroom-prices", {
      variantId: "carnival-limousine",
      stateCode: "TG",
      amountPaise: rupees(60_00_000),
      effectiveFrom: inDays(0),
      source: "Price list",
      confirmUnusual: true,
    });
    const taxFor = (buyer: string) =>
      roadTax(`variantId=carnival-limousine&pincode=500084&ownerType=${buyer}`);
    expect(await taxFor("individual")).toBe(rupees(12_60_000));
    expect(await taxFor("individual_additional")).toBe(rupees(13_80_000));
    expect(await taxFor("company")).toBe(rupees(15_00_000));
  });

  it("waives an electric car's tax up to 31 December 2026, and charges it from the next day", async () => {
    const charges = async (asOf: string) => {
      const { fixed } = await priceFor(
        `variantId=nexon-ev-creative-45&pincode=500084&asOf=${asOf}`,
      );
      return ["road_tax", "registration"].map(
        (code) => fixed.lines.find((line) => line.component === code)?.amountPaise,
      );
    };
    expect(await charges("2026-12-31")).toEqual([0, 0]);
    expect(await charges("2027-01-01")).toEqual([rupees(2_51_820), rupees(600)]);
  });

  it("shows buyers the rules prices are worked out from, without signing in", async () => {
    const { body } = await api.call<{ rules: Shown[]; insurance: object }>(
      "",
      "GET",
      "/v1/tax-rules?stateCode=TG",
    );
    // Without the waivers, whose number depends on the day this runs.
    const usualTax = body.rules.filter((r) => r.component === "road_tax" && !r.isException);
    expect(usualTax).toHaveLength(15);
    // Notes are written by staff for staff.
    expect(body.rules.some((rule) => "notes" in rule)).toBe(false);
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

  it("a yes counts only for the warning it answered", async () => {
    // Another person: each has their own limit on writes a minute.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
    const send = <T = Problem & { id: number }>(path: string, body: object) =>
      api.call<T>("editor-token", "POST", `/v1/admin/${path}`, body);
    await send("variants", { ...car, name: "GTX" });
    const mine = { ...price, variantId: "seltos-gtx" };
    await send("ex-showroom-prices", {
      ...mine,
      amountPaise: rupees(15_00_000),
      confirmUnusual: true,
    });
    const odd = { ...mine, amountPaise: rupees(19_00_000), effectiveFrom: inDays(10) };
    const first = await send("ex-showroom-prices", odd);
    expect(first.body.detail).toContain("15,00,000");

    // Someone else publishes a price in between, so the comparison is no longer the one read.
    const between = { ...mine, amountPaise: rupees(13_00_000), effectiveFrom: inDays(5) };
    expect((await send("ex-showroom-prices", between)).status).toBe(201);
    const yes = { ...odd, confirmUnusual: true };
    const again = await send("ex-showroom-prices", { ...yes, reviewedWarning: first.body.detail });
    expect(again.body).toMatchObject({ code: "unusual_amount" });
    expect(again.body.detail).toContain("13,00,000");
    const saved = await send("ex-showroom-prices", {
      ...yes,
      reviewedWarning: again.body.detail,
    });
    expect(saved.status).toBe(201);

    // The same for a row in a file, and for a correction.
    const rows = [{ ...mine, amountPaise: rupees(25_00_000), effectiveFrom: inDays(20) }];
    const file = { rows, save: true, confirmUnusual: true };
    const stale = await send<Report>("imports/ex-showroom-prices", {
      ...file,
      reviewedWarnings: [first.body.detail],
    });
    expect(stale.body).toMatchObject({ saved: false, rows: [{ unusual: true }] });
    const reviewedWarnings = stale.body.rows.map((row) => row.problem);
    const kept = await send<Report>("imports/ex-showroom-prices", { ...file, reviewedWarnings });
    expect(kept.body.saved).toBe(true);
    const correction = { amountPaise: rupees(30_00_000), source: "List", reason: "Typo" };
    const corrected = await send(`ex-showroom-prices/${saved.body.id}/correct`, {
      ...correction,
      confirmUnusual: true,
      reviewedWarning: "something else",
    });
    expect(corrected.body.code).toBe("unusual_amount");
  });
});

describe("prices published at the same moment", () => {
  it("each is compared with the price really before it", async () => {
    // 14% below and 14% above today's price: fine alone, 33% apart from each other.
    const price = (amount: number, day: number) => ({
      variantId: "nexon-creative-plus",
      stateCode: "TG",
      amountPaise: rupees(amount),
      effectiveFrom: inDays(day),
      source: "Tata price list",
    });
    const [single, file] = await Promise.all([
      post("ex-showroom-prices", price(9_63_200, 20)),
      post<Report>("imports/ex-showroom-prices", { rows: [price(12_76_800, 21)], save: true }),
    ]);
    // Whoever is first is saved; the other is asked about, or refused as too early.
    expect([single.status === 201, file.body.saved].filter(Boolean)).toHaveLength(1);
  });

  it("finds the price before a wrong one however long the history is", async () => {
    const published = { variantId: "creta-sx-o", stateCode: "TG", source: "Hyundai list" };
    const wrong = await post("ex-showroom-prices", {
      ...published,
      amountPaise: rupees(25_00_000),
      effectiveFrom: inDays(3),
      confirmUnusual: true,
    });
    await api.pool.query(
      `INSERT INTO ex_showroom_prices
         (variant_id, state_code, amount_paise, valid_during, source, created_by, withdrawn_at,
          withdrawn_reason)
       SELECT 'creta-sx-o', 'TG', 100000000, daterange('2025-01-01', '2025-01-02'), 'old', 'x', now(),
              'Typo'
         FROM generate_series(1, 40)`,
    );
    // Close to the wrong price, far from the one before it (16.18 lakh).
    const refused = await post(`ex-showroom-prices/${wrong.body.id}/correct`, {
      amountPaise: rupees(24_00_000),
      source: "Hyundai list",
      reason: "Typo",
    });
    expect(refused.body.detail).toContain("16,18,000");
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
    // Both are first prices, so both are asked about, as in the form.
    expect(asked.body.rows.map((r) => r.unusual)).toEqual([true, true]);
    const { rowCount } = await api.pool.query(
      `SELECT 1 FROM ex_showroom_prices WHERE variant_id LIKE 'sonet%'`,
    );
    expect(rowCount).toBe(0);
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

  it("doesn't tell the buyer a status the enquiry has left", async () => {
    const id = await send("55555555-5555-4555-8555-555555555555");
    const move = (body: object) =>
      api.call<{ statusChangedAt: string }>(
        "admin-token",
        "PATCH",
        `/v1/admin/enquiries/${id}`,
        body,
      );
    const sent = (await move({ status: "sent" })).body.statusChangedAt;
    const closed = (await move({ status: "closed", reason: "bought" })).body.statusChangedAt;
    const enquiries = new PostgresEnquiryRepository(api.pool);
    const event = { enquiryId: id };
    // The "sent" event retried after the enquiry was closed.
    expect(
      await enquiries.findStatusChange({ ...event, status: "sent", changedAt: sent }),
    ).toBeNull();
    expect(
      await enquiries.findStatusChange({ ...event, status: "closed", changedAt: closed }),
    ).toMatchObject({ status: "closed" });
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
