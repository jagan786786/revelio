import { describe, expect, it } from "vitest";

import { blankRule, newRuleSchema, toNewRule } from "@/features/admin-rules/lib/new-rule";

const valid = {
  ...blankRule(),
  stateCode: "TG",
  amount: "9.5",
  effectiveFrom: "2027-01-01",
  issuingAuthority: "Transport Dept",
  sourceReference: "G.O. 7",
};

describe("a new tax rule", () => {
  it("leaves out what applies to everyone", () => {
    expect(toNewRule({ ...valid, fuel: "electric", priceMin: "1000000" })).toEqual({
      jurisdiction: { level: "state", code: "TG" },
      component: "road_tax",
      charge: { kind: "percent", percent: 9.5 },
      conditions: {
        priceMinRupees: 1_000_000,
        priceMaxRupees: null,
        fuels: ["electric"],
        ownerType: null,
        paymentMode: null,
      },
      effectiveFrom: "2027-01-01",
      effectiveUntil: null,
      issuingAuthority: "Transport Dept",
      sourceReference: "G.O. 7",
      notes: null,
      isException: false,
    });
  });

  it("refuses a price range or dates the wrong way round, and odd amounts", () => {
    const wrong = [
      { priceMin: "2000000", priceMax: "1000000" },
      { effectiveUntil: "2026-12-31" },
      { amount: "140" },
      { kind: "fixed" as const, amount: "12.5" },
    ];
    expect(newRuleSchema.safeParse(valid).success).toBe(true);
    for (const change of wrong) {
      expect(newRuleSchema.safeParse({ ...valid, ...change }).success).toBe(false);
    }
  });
});
