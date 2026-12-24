import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Problem = { code: string; detail: string };
type Price = Problem & { fixed: { lines: { component: string; amountPaise: number }[] } };
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const post = <T = Problem & { id: number }>(path: string, body: object = {}) =>
  api.call<T>("admin-token", "POST", `/v1/admin/${path}`, body);
const rupees = (amount: number) => amount * 100;
const priceFor = async (query: string) =>
  (await api.call<Price>("user-token", "GET", `/v1/fair-price?${query}`)).body;
const roadTax = async (query: string) =>
  (await priceFor(query)).fixed.lines.find((line) => line.component === "road_tax")?.amountPaise;
const THAR = "variantId=thar-lx-4wd-at&pincode=500084";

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
});
