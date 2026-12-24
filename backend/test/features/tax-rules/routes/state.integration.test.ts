import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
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
