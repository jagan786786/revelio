import { describe, expect, it } from "vitest";

import type { CarVariant } from "./models";
import {
  safeContactLinks,
  toEnquiryReceipt,
  toShowroom,
  toShowroomComparison,
  type ApiRankedShowroom,
} from "./showroom-mappers";

const row: ApiRankedShowroom = {
  rank: 1,
  badges: ["best_value"],
  showroom: {
    id: "metro-motors",
    name: "Metro Motors",
    area: "Kondapur",
    contact: { phone: "+914012345678", whatsapp: "+919849012345", email: null, website: null },
  },
  distanceKm: 3.2,
  offer: { id: 42, collectedOn: "2026-12-10" },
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
      contact: { phone: "+914012345678", whatsapp: "+919849012345", email: null },
      highlights: [{ label: "₹13,200 of accessories included", tone: "positive" }],
    });
    expect(showroom.history).toEqual([{ label: "1 Nov", amount: 18_50_000 }]);
  });

  it("flags an incomplete quote first", () => {
    const showroom = toShowroom({ ...row, complete: false, missingCharges: ["insurance"] });
    expect(showroom.highlights[0]).toEqual({ label: "Leaves out insurance", tone: "negative" });
  });

  it("builds the comparison with the API's date in the source note", () => {
    const comparison = toShowroomComparison(
      { variantId: thar.id, asOf: "2026-12-21", radiusKm: 20, total: 1, showrooms: [row] },
      thar,
    );
    expect(comparison.showrooms).toHaveLength(1);
    expect(comparison.sourceNote).toContain("2026-12-21");
  });
});

describe("contact links", () => {
  it("keeps call, WhatsApp and email links", () => {
    const links = {
      call: "tel:+914012345678",
      whatsapp: "https://wa.me/919849012345?text=Hi%20Metro%20Motors",
      email: "mailto:sales@metro.example?subject=Enquiry%20AB12",
    };
    expect(safeContactLinks(links)).toEqual(links);
  });

  it("drops anything that could run script or leave for another site", () => {
    expect(
      safeContactLinks({
        call: "javascript:alert(1)",
        whatsapp: "https://evil.example/wa.me/9198",
        email: 'mailto:x"><script>',
      }),
    ).toEqual({ call: null, whatsapp: null, email: null });
  });

  it("gives the receipt a short reference", () => {
    const receipt = toEnquiryReceipt({
      enquiry: { id: "ab12cd34-0000-4000-8000-000000000000" },
      showroom: { name: "Metro Motors" },
      contactLinks: { call: "tel:+914012345678", whatsapp: null, email: null },
    });
    expect(receipt.reference).toBe("AB12CD34");
  });
});
