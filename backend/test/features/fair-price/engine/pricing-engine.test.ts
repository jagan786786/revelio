import { describe, expect, it } from "vitest";
import { basisPoints, rupees } from "../../../../src/shared/utils/money.js";
import {
  engineInput,
  exShowroom,
  nexonEv,
  rule,
  telanganaRules,
} from "../../../../src/features/fair-price/testing/fixtures.js";
import type {
  ChargeComponent,
  FairPrice,
} from "../../../../src/features/fair-price/models/fair-price.model.js";
import { calculateFairPrice } from "../../../../src/features/fair-price/engine/pricing-engine.js";
import {
  AmbiguousRuleError,
  NoApplicableRuleError,
} from "../../../../src/features/fair-price/errors/fair-price.errors.js";

/** Line amounts in rupees by component, which makes expectations easy to read. */
function amountsInRupees(result: FairPrice): Record<string, number> {
  return Object.fromEntries(result.fixedLines.map((line) => [line.component, line.amount / 100]));
}

function line(result: FairPrice, component: ChargeComponent) {
  return result.fixedLines.find((item) => item.component === component);
}

describe("calculateFairPrice", () => {
  it("prices a ₹15.25 lakh diesel car bought for cash in Telangana", () => {
    const result = calculateFairPrice(engineInput());

    expect(amountsInRupees(result)).toEqual({
      ex_showroom: 15_25_000,
      road_tax: 2_74_500, // 18% slab
      road_safety_cess: 5_000,
      registration: 600,
      hsrp: 1_100,
      smart_card: 200,
      tcs: 15_250, // 1% above ₹10 lakh
    });
    expect(result.fixedTotal).toBe(rupees(18_21_650));
    // 2.49% and 2.89% of ₹15,25,000 end in 50 paise and round up.
    expect(result.insurance).toMatchObject({ low: rupees(37_973), high: rupees(44_073) });
    expect(result.onRoad).toEqual({ low: rupees(18_59_623), high: rupees(18_65_723) });
  });

  it("explains each charge and keeps the rule id for auditing", () => {
    const roadTax = line(calculateFairPrice(engineInput()), "road_tax");

    expect(roadTax).toMatchObject({
      label: "Road tax (lifetime)",
      basis: "18% of ex-showroom ₹15,25,000",
      source: "test",
    });
    expect(roadTax?.ruleId).toEqual(expect.any(Number));
  });

  describe("price slabs: minimum inclusive, maximum exclusive", () => {
    it.each([
      [4_99_999, 64_999.87, "13%"],
      [5_00_000, 70_000, "14%"],
      [9_99_999, 1_39_999.86, "14%"],
      [10_00_000, 1_80_000, "18%"],
      [19_99_999, 3_59_999.82, "18%"],
      [20_00_000, 4_00_000, "20%"],
      [49_99_999, 9_99_999.8, "20%"],
      [50_00_000, 10_50_000, "21%"],
    ])("₹%i ex-showroom pays the %s slab", (price, _exact, rate) => {
      const roadTax = line(
        calculateFairPrice(engineInput({ exShowroom: exShowroom(price) })),
        "road_tax",
      );
      expect(roadTax?.basis).toContain(`${rate} of ex-showroom`);
    });

    it("rounds road tax to the nearest rupee", () => {
      const roadTax = line(
        calculateFairPrice(engineInput({ exShowroom: exShowroom(9_99_999) })),
        "road_tax",
      );
      expect(roadTax?.amount).toBe(rupees(1_40_000)); // ₹1,39,999.86
    });
  });

  it("charges TCS only when the price is strictly above ₹10 lakh", () => {
    const atThreshold = calculateFairPrice(engineInput({ exShowroom: exShowroom(10_00_000) }));
    const above = calculateFairPrice(engineInput({ exShowroom: exShowroom(10_00_001) }));

    expect(line(atThreshold, "tcs")).toBeUndefined();
    expect(line(above, "tcs")?.amount).toBe(rupees(10_000));
  });

  it("adds the hypothecation fee only on a loan", () => {
    expect(line(calculateFairPrice(engineInput()), "hypothecation")).toBeUndefined();
    expect(
      line(calculateFairPrice(engineInput({ paymentMode: "loan" })), "hypothecation")?.amount,
    ).toBe(rupees(1_500));
  });

  it("charges the road safety cess only from 1 March 2026", () => {
    expect(
      line(calculateFairPrice(engineInput({ asOf: "2026-02-28" })), "road_safety_cess"),
    ).toBeUndefined();
    expect(
      line(calculateFairPrice(engineInput({ asOf: "2026-03-01" })), "road_safety_cess")?.amount,
    ).toBe(rupees(5_000));
  });

  describe("time-boxed EV waiver", () => {
    const ev = { variant: nexonEv, exShowroom: exShowroom(13_99_000) };

    it("waives road tax and registration for EVs in 2026, and says why", () => {
      const result = calculateFairPrice(engineInput({ ...ev, asOf: "2026-12-31" }));

      expect(line(result, "road_tax")).toMatchObject({ amount: 0, basis: "EV road tax waiver" });
      expect(line(result, "registration")).toMatchObject({
        amount: 0,
        basis: "EV registration fee waiver",
      });
    });

    it("falls back to the normal slab once the waiver expires", () => {
      const result = calculateFairPrice(engineInput({ ...ev, asOf: "2027-01-01" }));

      expect(line(result, "road_tax")?.amount).toBe(rupees(2_51_820)); // 18%
      expect(line(result, "registration")?.amount).toBe(rupees(600));
    });

    it("covers company-owned EVs too, because the waiver has no owner condition", () => {
      const result = calculateFairPrice(engineInput({ ...ev, ownerType: "company" }));
      expect(line(result, "road_tax")?.amount).toBe(0);
    });
  });

  it("refuses to guess when a required charge has no rule", () => {
    expect(() => calculateFairPrice(engineInput({ ownerType: "company" }))).toThrow(
      NoApplicableRuleError,
    );
    expect(() => calculateFairPrice(engineInput({ ownerType: "company" }))).toThrow(
      "We can't price road tax for a diesel car bought by a company in Telangana yet.",
    );
  });

  it("prefers an RTO override to the state rule", () => {
    const rtoOverride = rule({
      component: "hsrp",
      jurisdiction: { level: "rto", code: "TG-07" },
      charge: { kind: "fixed", amount: rupees(1_250) },
    });
    const result = calculateFairPrice(engineInput({ rules: [...telanganaRules, rtoOverride] }));

    expect(line(result, "hsrp")).toMatchObject({ amount: rupees(1_250), ruleId: rtoOverride.id });
  });

  it("ignores rules for other states and other RTOs", () => {
    const elsewhere = [
      rule({
        component: "hsrp",
        jurisdiction: { level: "state", code: "KA" },
        charge: { kind: "fixed", amount: rupees(9_999) },
      }),
      rule({
        component: "hsrp",
        jurisdiction: { level: "rto", code: "TG-09" },
        charge: { kind: "fixed", amount: rupees(9_999) },
      }),
    ];
    const result = calculateFairPrice(engineInput({ rules: [...telanganaRules, ...elsewhere] }));

    expect(line(result, "hsrp")?.amount).toBe(rupees(1_100));
  });

  it("treats two equally specific rules with the same priority as a data error", () => {
    const duplicate = rule({
      component: "smart_card",
      charge: { kind: "fixed", amount: rupees(250) },
    });

    expect(() =>
      calculateFairPrice(engineInput({ rules: [...telanganaRules, duplicate] })),
    ).toThrow(AmbiguousRuleError);
  });

  it("uses insurance as a range, never a single number", () => {
    const result = calculateFairPrice(
      engineInput({ insurance: { low: basisPoints(200), high: basisPoints(300), source: "band" } }),
    );

    expect(result.insurance).toEqual({ low: rupees(30_500), high: rupees(45_750), source: "band" });
    expect(result.onRoad.high - result.onRoad.low).toBe(rupees(15_250));
  });
});
