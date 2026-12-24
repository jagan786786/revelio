import { beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Problem = { code: string; detail: string };
type Shown = { component: string; isException: boolean };
type Price = Problem & { fixed: { lines: { component: string; amountPaise: number }[] } };
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const post = <T = Problem & { id: number }>(path: string, body: object = {}) =>
  api.call<T>("admin-token", "POST", `/v1/admin/${path}`, body);
const rupees = (amount: number) => amount * 100;
const priceFor = async (query: string) =>
  (await api.call<Price>("user-token", "GET", `/v1/fair-price?${query}`)).body;
const roadTax = async (query: string) =>
  (await priceFor(query)).fixed.lines.find((line) => line.component === "road_tax")?.amountPaise;
const usual = { priceMinPaise: 0, priceMaxPaise: null, fuels: null };
const THAR = "variantId=thar-lx-4wd-at&pincode=500084";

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

describe("adding rules and states", () => {
  const hybrid = {
    jurisdiction: { level: "state", code: "TG" },
    component: "road_tax",
    conditions: { ...usual, fuels: ["diesel"], ownerType: "individual", paymentMode: null },
    charge: { rateBps: 900 },
    effectiveFrom: inDays(0),
    issuingAuthority: "Test Transport Department",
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
    const price = {
      variantId: "thar-lx-4wd-at",
      stateCode: "KA",
      amountPaise: rupees(15_40_000),
      effectiveFrom: inDays(0),
      source: "Price list",
      confirmUnusual: true,
    };
    // No price before there are rules to complete it with.
    const early = await post("ex-showroom-prices", price);
    expect(early.body.code).toBe("rules_incomplete");
    expect(early.body.detail).toContain("road tax");
    const place = "variantId=thar-lx-4wd-at&pincode=560034";
    expect((await priceFor(place)).code).toBe("price_not_available");

    for (const [component, charge] of [
      ["road_tax", { rateBps: 1_700 }],
      ["registration", { amountPaise: rupees(600) }],
    ] as const) {
      const rule = { ...hybrid, component, charge, jurisdiction: { level: "state", code: "KA" } };
      const added = await post("tax-rules", { ...rule, conditions: usual });
      expect(added.status, JSON.stringify(added.body)).toBe(201);
    }
    expect((await post("ex-showroom-prices", price)).status).toBe(201);
    expect(await roadTax(place)).toBe(rupees(2_61_800));

    // Now a car on sale depends on them.
    const { rows } = await api.pool.query<{ id: number }>(
      "SELECT id FROM tax_rules WHERE jurisdiction_code = 'KA' AND component = 'road_tax'",
    );
    const undone = await post(`tax-rules/${String(rows[0]?.id)}/undo`);
    expect(undone.body.code).toBe("rule_gap");
    expect(await roadTax(place)).toBe(rupees(2_61_800));
  });

  it("refuses a price some kinds of buyer would get an error for", async () => {
    const state = { code: "GA", name: "Goa", lowBps: 250, highBps: 300, source: "Test band" };
    await post("states", state);
    const goa = { ...hybrid, jurisdiction: { level: "state", code: "GA" } };
    await post("tax-rules", {
      ...goa,
      component: "registration",
      charge: { amountPaise: rupees(600) },
      conditions: usual,
    });
    await post("tax-rules", { ...goa, conditions: { ...usual, ownerType: "individual" } });
    const refused = await post("ex-showroom-prices", {
      variantId: "creta-sx-o",
      stateCode: "GA",
      amountPaise: rupees(16_00_000),
      effectiveFrom: inDays(0),
      source: "Price list",
      confirmUnusual: true,
    });
    expect(refused.body).toMatchObject({ code: "rules_incomplete" });
    expect(refused.body.detail).toMatch(/second car|company/);
  });
});
