import type { CarVariant } from "@/services/fairquote/catalogue/catalogue.types";
import {
  toShowroom,
  toShowroomComparison,
  type ApiRankedShowroom,
} from "@/services/fairquote/showrooms/showrooms.mapper";
import { describe, expect, it } from "vitest";

const row: ApiRankedShowroom = {
  rank: 1,
  badges: ["best_value"],
  showroom: {
    id: "metro-motors",
    name: "Metro Motors",
    area: "Kondapur",
    location: { latitude: 17.46, longitude: 78.36 },
    contact: { phone: "+914012345678", whatsapp: "+919849012345", email: null, website: null },
  },
  distanceKm: 3.2,
  offer: { id: 42, collectedOn: "2026-12-10", source: "dealer_quote" },
  adjustment: null,
  pricing: { payablePaise: 18_36_600_00, valuePricePaise: 18_23_400_00 },
  reasons: [{ tone: "positive", text: "₹13,200 of accessories included" }],
  complete: true,
  missingCharges: [],
  confidence: "verified",
  daysSinceCollected: 2,
  history: [{ validFrom: "2026-11-01", payablePaise: 18_50_000_00 }],
};

const thar: CarVariant = {
  id: "thar-lx-4wd-at",
  brand: "Mahindra",
  model: "Thar",
  variant: "LX 4WD AT",
  name: "Mahindra Thar LX 4WD AT",
  exShowroom: 0,
};

describe("toShowroom", () => {
  it("maps paise to rupees and keeps the offer and contact for enquiries", () => {
    const showroom = toShowroom(row);
    expect(showroom).toMatchObject({
      id: "metro-motors",
      price: 18_36_600,
      valuePrice: 18_23_400,
      complete: true,
      badges: ["best_value"],
      verifiedDaysAgo: 2,
      offerId: 42,
      source: "dealer_quote",
      collectedOn: "2026-12-10",
      contact: { phone: "+914012345678", whatsapp: "+919849012345", email: null },
      highlights: [{ label: "₹13,200 of accessories included", tone: "positive" }],
    });
    expect(showroom.history).toEqual([{ label: "1 Nov", amount: 18_50_000 }]);
  });

  it("says what a quote for another kind of buyer was changed by", () => {
    expect(toShowroom(row).adjustment).toBeUndefined();
    const lines = [{ label: "Road tax", quotedPaise: 2_74_500_00, amountPaise: 3_05_000_00 }];
    expect(
      toShowroom({ ...row, adjustment: { quotedFor: "individual", lines } }).adjustment,
    ).toEqual({ quotedFor: "individual", lines: [{ label: "Road tax", difference: 30_500 }] });
  });

  it("flags an incomplete quote first", () => {
    const showroom = toShowroom({ ...row, complete: false, missingCharges: ["insurance"] });
    expect(showroom.highlights[0]).toEqual({ label: "Leaves out insurance", tone: "negative" });
  });

  it("keeps the API's own total and price range, not those of the page it sent", () => {
    const priceRange = { completeQuotes: 51, lowestPaise: 100, highestPaise: 25_00_000_00 };
    const api = { variantId: thar.id, asOf: "2026-12-21", radiusKm: 20, showrooms: [row] };
    expect(toShowroomComparison({ ...api, total: 51, priceRange }, thar)).toMatchObject({
      total: 51,
      priceRange: { completeQuotes: 51, lowest: 1, highest: 25_00_000 },
    });
  });

  it("builds the comparison with the API's date in the source note", () => {
    const comparison = toShowroomComparison(
      {
        variantId: thar.id,
        asOf: "2026-12-21",
        radiusKm: 20,
        total: 1,
        priceRange: null,
        showrooms: [row],
      },
      thar,
    );
    expect(comparison.showrooms).toHaveLength(1);
    expect(comparison.sourceNote).toContain("2026-12-21");
  });
});
