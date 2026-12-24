import { describe, expect, it } from "vitest";
import { paise } from "../../../../src/shared/utils/money.js";
import type { FairPriceForAudit } from "../../../../src/features/quote-audit/models/quote-audit.model.js";
import { auditQuote } from "../../../../src/features/quote-audit/engine/audit-engine.js";

const fair: FairPriceForAudit = {
  variant: { id: "car" },
  asOf: "2026-12-11",
  fixedLines: [
    {
      component: "ex_showroom",
      label: "Ex-showroom",
      amount: paise(10_00_000_00),
      basis: "price list",
    },
    { component: "road_tax", label: "Road tax", amount: paise(1_00_000_00), basis: "13%" },
  ],
  insurance: { low: paise(40_000_00), high: paise(55_000_00), source: "IRDAI" },
};

describe("auditQuote", () => {
  it("judges each kind of line with its own rule", () => {
    const audit = auditQuote(
      [
        { code: "ex_showroom", amount: paise(10_00_000_00) },
        { code: "road_tax", amount: paise(1_00_400_00) }, // within ₹500: rounding
        { code: "insurance", amount: paise(60_000_00) },
        { code: "handling", amount: paise(15_000_00) },
        { code: "hypothecation", amount: paise(1_500_00) }, // not in this cash purchase
      ],
      fair,
    );
    expect(audit.lines.map((line) => [line.code, line.verdict, line.overcharge])).toEqual([
      ["ex_showroom", "fair", 0],
      ["road_tax", "fair", 0],
      ["insurance", "overcharged", 5_000_00],
      ["handling", "refusable", 15_000_00],
      ["hypothecation", "overcharged", 1_500_00],
    ]);
    expect(audit.lines[2]?.fairHigh).toBe(55_000_00);
    expect(audit.overcharge).toBe(5_000_00 + 15_000_00 + 1_500_00);
    expect(audit.dealerTotal).toBe(10_00_000_00 + 1_00_400_00 + 60_000_00 + 15_000_00 + 1_500_00);
  });

  it.each([
    [40_000_00, 0],
    [40_500_01, 0], // above the low end, inside the range: a fair price
    [55_000_00, 0],
    [55_500_00, 0], // ₹500 over the high end: rounding
    [55_500_01, 500_01],
  ])("insurance of %i paise is %i over the range", (amount, overcharge) => {
    const [line] = auditQuote([{ code: "insurance", amount: paise(amount) }], fair).lines;
    expect(line).toMatchObject({
      overcharge,
      verdict: overcharge > 0 ? "overcharged" : "fair",
      fairAmount: 40_000_00,
      fairHigh: 55_000_00,
    });
  });
});
