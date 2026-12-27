import { describe, expect, it } from "vitest";

import { offerSchema, type OfferValues } from "@/features/admin-offers/lib/schema";

const valid: OfferValues = {
  showroomId: "metro-motors",
  variantId: "thar-lx-4wd-at",
  ownerType: "individual",
  effectiveFrom: "2026-12-21",
  collectedOn: "2026-12-20",
  source: "dealer_quote",
  waitingDays: "30",
  notes: "",
  insuranceCover: "unknown" as const,
  insuranceYears: "1",
  insuranceAddOns: [],
  charges: [
    { code: "ex_showroom", amountRupees: "1525000" },
    { code: "road_tax", amountRupees: "259250" },
    { code: "registration", amountRupees: "3500" },
    { code: "insurance", amountRupees: "62000" },
  ],
  benefits: [],
};

describe("offerSchema", () => {
  it("accepts a complete quote", () => {
    expect(offerSchema.safeParse(valid).success).toBe(true);
  });

  it("names the required charges that are missing, like the API", () => {
    const result = offerSchema.safeParse({ ...valid, charges: valid.charges.slice(0, 2) });
    expect(result.error?.issues[0]?.message).toBe("Add Registration, Insurance");
  });

  it("refuses the same charge twice", () => {
    const charges = [...valid.charges, { code: "road_tax" as const, amountRupees: "1" }];
    const result = offerSchema.safeParse({ ...valid, charges });
    expect(result.error?.issues.map((issue) => issue.message)).toContain("Each charge once");
  });
});
