import { describe, expect, it } from "vitest";

import type { TaxRule } from "@/services/fairquote";
import { describeCharge, describeConditions } from "@/lib/describe-tax-rule";

const rule = (conditions: Partial<TaxRule["conditions"]>): TaxRule => ({
  id: 1,
  jurisdiction: { level: "state", code: "TG" },
  component: "road_tax",
  charge: { kind: "percent", percent: 14 },
  validFrom: "2026-01-01",
  validUntil: null,
  sourceReference: "",
  notes: null,
  issuingAuthority: null,
  reviewedBy: null,
  reviewedAt: null,
  replacesId: null,
  replaced: false,
  added: false,
  isException: false,
  conditions: {
    priceMinRupees: 0,
    priceMaxRupees: null,
    fuels: null,
    ownerType: null,
    paymentMode: null,
    ...conditions,
  },
});

describe("describing a rule", () => {
  it("says who and what it applies to", () => {
    expect(describeConditions(rule({}))).toBe("Every car and buyer");
    expect(
      describeConditions(
        rule({ ownerType: "individual", priceMinRupees: 1_000_000, priceMaxRupees: 2_000_000 }),
      ),
    ).toBe("First cars · ₹10 L up to ₹20 L");
    expect(describeConditions(rule({ fuels: ["electric"] }))).toBe("Electric cars");
  });

  it("shows a share or an amount", () => {
    expect(describeCharge({ kind: "percent", percent: 2.5 })).toBe("2.5% of ex-showroom");
    expect(describeCharge({ kind: "fixed", rupees: 1_100 })).toBe("₹1,100");
  });
});
