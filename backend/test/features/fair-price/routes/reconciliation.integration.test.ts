/**
 * FQ-006: each line and total against figures worked out by hand from the published rules, not
 * by this code. Any change here needs the same sum done again on paper.
 *
 *   Road tax   G.O.Ms. No. 53: 18% from ₹10 lakh to below ₹20 lakh, 20% for a second car or a company
 *   TCS        1% of the whole price when it is above ₹10 lakh
 *   Fixed      cess ₹5,000 · registration ₹600 · number plate ₹1,100 · smart card ₹200
 *   Loan       hypothecation ₹1,500
 *   Insurance  2.49% to 2.89% of the ex-showroom price, to the nearest rupee (a sample band)
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Price = {
  fixed: { lines: { component: string; amountPaise: number }[]; totalPaise: number };
  insurance: { lowPaise: number; highPaise: number };
  onRoad: { lowPaise: number; highPaise: number };
};
const DAY = "2026-12-24";
const priceFor = async (variantId: string, buyer: string, payment: string, asOf = DAY) => {
  const query = new URLSearchParams({
    ...{ variantId, asOf, pincode: "500084" },
    ...{ ownerType: buyer, paymentMode: payment },
  });
  return (await api.call<Price>("", "GET", `/v1/fair-price?${query.toString()}`)).body;
};
const inRupees = ({ fixed, insurance, onRoad }: Price) => ({
  lines: Object.fromEntries(fixed.lines.map((l) => [l.component, l.amountPaise / 100])),
  total: fixed.totalPaise / 100,
  insurance: [insurance.lowPaise / 100, insurance.highPaise / 100],
  onRoad: [onRoad.lowPaise / 100, onRoad.highPaise / 100],
});

/** The Thar, ₹15,25,000. */
const THAR = {
  ex_showroom: 15_25_000,
  road_tax: 2_74_500,
  road_safety_cess: 5_000,
  registration: 600,
  hsrp: 1_100,
  smart_card: 200,
  tcs: 15_250,
};
const SECOND = { ...THAR, road_tax: 3_05_000 };
const LOAN = { hypothecation: 1_500 };

describe("prices against figures worked out by hand", () => {
  it.each([
    ["individual", "cash", THAR, 18_21_650, [18_59_623, 18_65_723]],
    ["individual", "loan", { ...THAR, ...LOAN }, 18_23_150, [18_61_123, 18_67_223]],
    ["individual_additional", "cash", SECOND, 18_52_150, [18_90_123, 18_96_223]],
    ["individual_additional", "loan", { ...SECOND, ...LOAN }, 18_53_650, [18_91_623, 18_97_723]],
    ["company", "cash", SECOND, 18_52_150, [18_90_123, 18_96_223]],
    ["company", "loan", { ...SECOND, ...LOAN }, 18_53_650, [18_91_623, 18_97_723]],
  ])("Thar, %s, %s", async (buyer, payment, lines, total, onRoad) => {
    expect(inRupees(await priceFor("thar-lx-4wd-at", buyer, payment))).toEqual({
      lines,
      total,
      insurance: [37_973, 44_073], // 37,972.50 and 44,072.50
      onRoad,
    });
  });

  it.each([
    ["creta-sx-o", DAY, 19_32_320],
    ["nexon-creative-plus", DAY, 13_39_700],
    ["nexon-ev-creative-45", "2026-12-31", 14_19_290], // last day of the electric waiver
    ["nexon-ev-creative-45", "2027-01-01", 16_71_710],
  ])("%s on %s", async (variantId, asOf, total) => {
    expect(inRupees(await priceFor(variantId, "individual", "cash", asOf)).total).toBe(total);
  });

  it("on both sides of every price limit", async () => {
    // [ex-showroom, first car, company], in rupees, without insurance.
    const expected: [number, number, number][] = [
      [4_99_999, 5_71_899, 5_81_899], // 13% / 15%
      [5_00_000, 5_76_900, 5_86_900], // 14% / 16%
      [9_99_999, 11_46_899, 11_66_899],
      [10_00_000, 11_86_900, 12_06_900], // 18% / 20%, no TCS at exactly ten lakh
      [10_00_001, 11_96_901, 12_16_901], // TCS starts
      [19_99_999, 23_86_899, 24_26_899],
      [20_00_000, 24_26_900, 24_66_900], // 20% / 22%
      [49_99_999, 60_56_899, 61_56_899],
      [50_00_000, 61_06_900, 63_06_900], // 21% / 25%
    ];
    // One car whose price is another one each day.
    await api.pool.query(
      `INSERT INTO variants (id, model_id, name, fuel, transmission)
       SELECT 'limits', model_id, 'Limits', 'petrol', 'manual' FROM variants WHERE id = 'creta-sx-o'`,
    );
    const actual: typeof expected = [];
    for (const [i, [price]] of expected.entries()) {
      const asOf = `2026-12-${String(i + 1).padStart(2, "0")}`;
      await api.pool.query(
        `INSERT INTO ex_showroom_prices (variant_id, state_code, amount_paise, valid_during, source, created_by)
         VALUES ('limits', 'TG', $1, daterange($2::date, $2::date + 1), 'test', 'x')`,
        [price * 100, asOf],
      );
      const [first, company] = await Promise.all(
        ["individual", "company"].map((buyer) => priceFor("limits", buyer, "cash", asOf)),
      );
      actual.push([
        price,
        (first?.fixed.totalPaise ?? 0) / 100,
        (company?.fixed.totalPaise ?? 0) / 100,
      ]);
    }
    expect(actual).toEqual(expected);
  });

  it("the price page, the comparison and the quote check give one total", async () => {
    const totals = async () => {
      const car = { variantId: "thar-lx-4wd-at", pincode: "500084" };
      const price = await priceFor(car.variantId, "company", "loan");
      const compared = await api.call<{ fair: { fixedTotalPaise: number } }>(
        "",
        "GET",
        `/v1/showrooms?variantId=${car.variantId}&pincode=${car.pincode}&ownerType=company&paymentMode=loan`,
      );
      const audit = await api.call<{ lines: { code: string; fairAmountPaise: number }[] }>(
        "",
        "POST",
        "/v1/quote-audits",
        {
          ...car,
          ownerType: "company",
          paymentMode: "loan",
          asOf: DAY,
          lines: price.fixed.lines.map((line) => ({
            code: line.component,
            amountPaise: line.amountPaise,
          })),
        },
      );
      return [
        price.fixed.totalPaise,
        compared.body.fair.fixedTotalPaise,
        audit.body.lines.reduce((sum, line) => sum + line.fairAmountPaise, 0),
      ].map((paise) => paise / 100);
    };
    expect(await totals()).toEqual([18_53_650, 18_53_650, 18_53_650]);
  });
});
