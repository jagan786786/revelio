import { describe, expect, it } from "vitest";
import {
  daysBetween,
  evaluateOffer,
  FRESH_FOR_DAYS,
  missingCharges,
  requiredCharges,
} from "../../../../src/features/showrooms/engine/offer-evaluator.js";
import type { Reason } from "../../../../src/features/showrooms/models/showroom.model.js";
import {
  benefit,
  charges,
  fairPrice,
  lineAudit,
  offer,
  TODAY,
} from "../../../../src/features/showrooms/testing/offer-fixtures.js";
import { rupees } from "../../../../src/shared/utils/money.js";

const texts = (reasons: Reason[]) => reasons.map((reason) => reason.text);
const evaluate = (
  given: Parameters<typeof offer>[0] = {},
  audit = lineAudit(),
  asOf = TODAY,
  fair = fairPrice(),
) => evaluateOffer(offer(given), audit, fair, asOf);

describe("requiredCharges", () => {
  it("asks for every fixed charge the buyer pays, plus insurance", () => {
    expect(requiredCharges(fairPrice()).map((charge) => charge.code)).toEqual([
      "ex_showroom",
      "road_tax",
      "road_safety_cess",
      "registration",
      "hsrp",
      "smart_card",
      "tcs",
      "insurance",
    ]);
  });

  it("does not ask for hypothecation, which depends on how the buyer pays", () => {
    const fair = fairPrice({
      fixedLines: [
        { component: "road_tax", label: "Road tax (lifetime)", amount: rupees(2_74_500) },
        { component: "hypothecation", label: "Hypothecation", amount: rupees(1_500) },
      ],
    });

    expect(requiredCharges(fair).map((charge) => charge.code)).toEqual(["road_tax", "insurance"]);
  });

  it("does not ask for a charge this state waives", () => {
    const fair = fairPrice({
      fixedLines: [
        { component: "road_tax", label: "Road tax (lifetime)", amount: rupees(2_74_500) },
        { component: "road_safety_cess", label: "Road safety cess", amount: rupees(0) },
      ],
    });

    expect(requiredCharges(fair).map((charge) => charge.code)).toEqual(["road_tax", "insurance"]);
  });
});

describe("missingCharges", () => {
  it("finds nothing missing in a complete quote", () => {
    expect(missingCharges(offer(), fairPrice())).toEqual([]);
  });

  it("names, in plain words, what a quote leaves out", () => {
    const partial = offer({ charges: charges({ insurance: null, tcs: null }) });

    expect(missingCharges(partial, fairPrice())).toEqual(["TCS", "Insurance"]);
  });

  it("ignores extras the quote adds on top", () => {
    const withExtras = offer({ charges: charges({ accessories: 25_000, handling: 10_000 }) });

    expect(missingCharges(withExtras, fairPrice())).toEqual([]);
  });
});

describe("daysBetween", () => {
  it.each([
    ["2026-12-01", "2026-12-11", 10],
    ["2026-12-11", "2026-12-11", 0],
    ["2026-12-11", "2026-12-01", -10],
    ["2026-02-27", "2026-03-02", 3],
  ])("%s to %s is %i days", (from, to, expected) => {
    expect(daysBetween(from, to)).toBe(expected);
  });
});

describe("evaluateOffer amounts", () => {
  it("adds up every charge on the quote", () => {
    expect(evaluate().quoted).toBe(rupees(18_61_650));
  });

  it("takes off money every buyer gets, and lists the rest as conditional", () => {
    const result = evaluate({
      benefits: [
        benefit({ kind: "cash_discount", value: rupees(20_000) }),
        benefit({ kind: "exchange_bonus", value: rupees(30_000), conditions: "if you trade in" }),
      ],
    });

    expect(result.cashDiscount).toBe(rupees(20_000));
    expect(result.payable).toBe(rupees(18_41_650));
    expect(result.conditionalSavings.map((saving) => saving.kind)).toEqual(["exchange_bonus"]);
  });

  it("counts an included extra as value, not as money off", () => {
    const result = evaluate({
      benefits: [
        benefit({
          kind: "extended_warranty",
          description: "3-year warranty",
          value: rupees(40_000),
        }),
      ],
    });

    expect(result.cashDiscount).toBe(0);
    expect(result.payable).toBe(result.quoted);
    expect(result.includedValue).toBe(rupees(40_000));
    expect(result.valuePrice).toBe(rupees(18_21_650));
  });

  it("never lets a discount larger than the quote make the price negative", () => {
    const result = evaluate({
      charges: charges({ ex_showroom: 1_000 }),
      benefits: [benefit({ value: rupees(10_00_000) })],
    });

    expect(result.payable).toBe(0);
    expect(result.valuePrice).toBe(0);
  });

  it("separates a refusable add-on from being overcharged on what you must pay", () => {
    const audit = lineAudit([
      { code: "road_tax", label: "Road tax", verdict: "overcharged", overcharge: rupees(5_000) },
      { code: "handling", label: "Handling", verdict: "refusable", overcharge: rupees(10_000) },
    ]);

    const result = evaluate({}, audit);

    expect(result.refusable).toBe(rupees(10_000));
    expect(result.overcharge).toBe(rupees(5_000));
  });
});

describe("evaluateOffer confidence", () => {
  it("trusts a dealer quote collected today", () => {
    expect(evaluate().confidence).toBe("verified");
    expect(evaluate().daysSinceCollected).toBe(0);
  });

  it(`calls a quote older than ${String(FRESH_FOR_DAYS)} days an estimate`, () => {
    const stale = evaluate({ collectedOn: "2026-10-01" });

    expect(stale.daysSinceCollected).toBe(71);
    expect(stale.confidence).toBe("estimated");
    expect(texts(stale.reasons)).toContain("Quote is 71 days old");
  });

  it("still trusts a quote collected exactly at the limit", () => {
    expect(evaluate({ collectedOn: "2026-11-11" }).daysSinceCollected).toBe(FRESH_FOR_DAYS);
    expect(evaluate({ collectedOn: "2026-11-11" }).confidence).toBe("verified");
  });

  it("calls a buyer's own report an estimate however fresh it is", () => {
    expect(evaluate({ source: "buyer_report" }).confidence).toBe("estimated");
  });

  it("reads a quote collected after today as collected today", () => {
    expect(evaluate({ collectedOn: "2027-01-01" }).daysSinceCollected).toBe(0);
  });
});

describe("evaluateOffer reasons", () => {
  it("says what a buyer pays too much for, worst first", () => {
    const audit = lineAudit([
      { code: "insurance", label: "Insurance", verdict: "overcharged", overcharge: rupees(8_000) },
      { code: "road_tax", label: "Road tax", verdict: "overcharged", overcharge: rupees(5_000) },
      { code: "handling", label: "Handling", verdict: "refusable", overcharge: rupees(10_000) },
    ]);

    expect(texts(evaluate({ charges: charges({ handling: 10_000 }) }, audit).reasons)).toEqual([
      "Insurance ₹8,000 above the usual range",
      "Road tax ₹5,000 above fair",
      "Handling ₹10,000 (you can refuse)",
      "Delivery in about 2 weeks",
    ]);
  });

  it("gives credit for fair insurance and no handling charge", () => {
    const audit = lineAudit([{ code: "insurance", label: "Insurance", verdict: "fair" }]);

    expect(texts(evaluate({}, audit).reasons)).toContain("Insurance at a fair rate");
    expect(texts(evaluate({}, audit).reasons)).toContain("No handling charges");
  });

  it("says nothing about insurance when the audit did not look at it", () => {
    expect(texts(evaluate().reasons)).not.toContain("Insurance at a fair rate");
  });

  it("describes money off, included extras and conditional offers differently", () => {
    const result = evaluate({
      benefits: [
        benefit({ kind: "cash_discount", value: rupees(20_000) }),
        benefit({ kind: "accessories", description: "Floor mats", value: rupees(6_000) }),
        benefit({
          kind: "exchange_bonus",
          description: "Exchange bonus",
          value: rupees(30_000),
          conditions: "if you trade in a car",
        }),
      ],
    });

    expect(texts(result.reasons)).toContain("₹20,000 cash discount");
    expect(texts(result.reasons)).toContain("Includes floor mats (worth ₹6,000)");
    expect(texts(result.reasons)).toContain("Exchange bonus ₹30,000: if you trade in a car");
  });

  it("rounds the wait to whole weeks and counts a short wait as one", () => {
    expect(texts(evaluate({ waitingDays: 7 }).reasons)).toContain("Delivery in about 1 week");
    expect(texts(evaluate({ waitingDays: 2 }).reasons)).toContain("Delivery in about 1 week");
    expect(texts(evaluate({ waitingDays: 30 }).reasons)).toContain("Delivery in about 4 weeks");
  });

  it("says nothing about delivery when the wait is unknown", () => {
    expect(texts(evaluate({ waitingDays: null }).reasons)).not.toContain(
      "Delivery in about 2 weeks",
    );
  });

  it("warns first, and in plain words, when the quote is not comparable", () => {
    const partial = evaluate({ charges: charges({ insurance: null }) });

    expect(partial.complete).toBe(false);
    expect(partial.missingCharges).toEqual(["Insurance"]);
    expect(texts(partial.reasons)[0]).toBe("Quote leaves out insurance: you'd pay more");
  });
});
