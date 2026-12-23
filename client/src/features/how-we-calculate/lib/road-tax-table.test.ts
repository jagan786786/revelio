import { describe, expect, it } from "vitest";

import type { RuleInForce } from "@/services/fairquote";
import { demoRoadTaxRows, roadTaxRows } from "./road-tax-table";

const rule = (conditions: Partial<RuleInForce["conditions"]>, percent: number): RuleInForce => ({
  id: 1,
  jurisdiction: { level: "state", code: "TG" },
  component: "road_tax",
  charge: { kind: "percent", percent },
  validFrom: "2026-01-01",
  validUntil: null,
  sourceReference: "",
  notes: null,
  conditions: {
    priceMinRupees: 0,
    priceMaxRupees: null,
    fuels: null,
    ownerType: null,
    paymentMode: null,
    ...conditions,
  },
});

describe("roadTaxRows", () => {
  it("pairs first-car and other rates by slab, cheapest first, without waivers", () => {
    const above = { priceMinRupees: 1_000_000 };
    const below = { priceMaxRupees: 1_000_000 };
    expect(
      roadTaxRows([
        rule({ ...above, ownerType: "company" }, 20),
        rule({ ...above, ownerType: "individual" }, 18),
        rule({ ...below, ownerType: "individual_additional" }, 16),
        rule({ ...below, ownerType: "individual" }, 14),
        rule({ fuels: ["electric"] }, 0),
      ]),
    ).toEqual([
      { price: "Below ₹10 L", first: "14%", other: "16%" },
      { price: "₹10 L and above", first: "18%", other: "20%" },
    ]);
  });

  it("falls back to the demo's rules", () => {
    expect(demoRoadTaxRows()[2]).toEqual({
      price: "₹10 lakh to ₹20 lakh",
      first: "18%",
      other: "20%",
    });
  });
});
