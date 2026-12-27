import { describe, expect, it } from "vitest";

import {
  toQuoteBody,
  toSavedQuote,
  type ApiSavedQuote,
} from "@/services/fairquote/saved-quotes/saved-quotes.mapper";

const api: ApiSavedQuote = {
  id: "q1",
  name: "First offer",
  variantName: "Mahindra Thar",
  currentVersion: 2,
  versions: [{ version: 1, createdAt: "2026-12-20T10:00:00Z", payablePaise: 15_05_000_00 }],
  version: {
    version: 1,
    createdAt: "2026-12-20T10:00:00Z",
    variantId: "thar",
    pincode: "500084",
    ownerType: "individual",
    paymentMode: "loan",
    dealerName: "Deccan Auto",
    quotedOn: "2026-12-19",
    expiresOn: null,
    lines: [
      { code: "ex_showroom", amountPaise: 15_25_000_00 },
      { code: "handling", amountPaise: 0 },
      { code: "tcs", amountPaise: 15_000_00 },
    ],
    discounts: [{ kind: "cash", amountPaise: 20_000_00, applies: true }],
    payablePaise: 15_20_000_00,
    audit: {
      lines: [
        { code: "ex_showroom", label: "Ex-showroom", overchargePaise: 0 },
        { code: "handling", label: "Handling", overchargePaise: 0 },
        { code: "tcs", label: "TCS", overchargePaise: 15_000_00 },
      ],
      missing: [{ code: "road_tax", label: "Road tax" }],
      fairPrice: {
        variant: { id: "thar", brand: "M", model: "Thar", name: "LX", displayName: "M Thar LX" },
        location: { pincode: "500084", locality: "Kondapur", rtoCode: "TG-07", stateName: "RR" },
        asOf: "2026-12-20",
        ownerType: "individual",
        paymentMode: "loan",
        fixed: {
          lines: [
            {
              component: "ex_showroom",
              label: "Ex-showroom",
              amountPaise: 15_25_000_00,
              basis: "",
              source: "",
            },
            {
              component: "road_tax",
              label: "Road tax",
              amountPaise: 2_74_500_00,
              basis: "",
              source: "",
            },
          ],
          totalPaise: 17_99_500_00,
        },
        insurance: { lowPaise: 40_000_00, highPaise: 60_000_00, source: "" },
        onRoad: { lowPaise: 18_39_500_00, highPaise: 18_59_500_00 },
      },
    },
  },
};

describe("a saved quote", () => {
  const saved = toSavedQuote(api);
  const amount = (id: string) => saved.check.lines.find((line) => line.id === id)?.dealerAmount;

  it("shows the dealer's amounts against the fair price of that day", () => {
    expect(amount("ex_showroom")).toBe(15_25_000);
    expect(amount("road_tax")).toBe(0); // not on the quote…
    expect(saved.missing).toEqual(["Road tax"]); // …and said so
    expect(saved.check.fair.fairLow).toBe(18_39_500);
    // Not a charge on this purchase, but it is on the paper.
    expect(saved.check.lines.find((line) => line.id === "tcs")).toMatchObject({
      label: "TCS",
      dealerAmount: 15_000,
      fairAmount: 0,
      overcharge: 15_000,
    });
  });

  it("goes back to the API as it came: ₹0 stays ₹0, and missing stays missing", () => {
    const { lines, discounts, ...rest } = toQuoteBody(saved.check, saved.details);
    expect([...lines].sort((a, b) => a.code.localeCompare(b.code))).toEqual(
      [...api.version.lines].sort((a, b) => a.code.localeCompare(b.code)),
    );
    expect(discounts).toEqual(api.version.discounts);
    expect(rest).toEqual({
      name: "First offer",
      dealerName: "Deccan Auto",
      quotedOn: "2026-12-19",
      expiresOn: null,
      variantId: "thar",
      pincode: "500084",
      ownerType: "individual",
      paymentMode: "loan",
    });
  });

  it("keeps an extended warranty among the listed lines, with an amount or at ₹0", () => {
    for (const amountPaise of [18_000_00, 0]) {
      const withWarranty = structuredClone(api);
      withWarranty.version.lines.push({ code: "extended_warranty", amountPaise });
      const again = toSavedQuote(withWarranty);
      if (amountPaise > 0) {
        const listed = again.check.lines.filter((l) => again.details.listedLines.includes(l.id));
        expect(listed.map((line) => line.dealerAmount)).toContain(18_000);
      }
      expect(toQuoteBody(again.check, again.details).lines).toContainEqual({
        code: "extended_warranty",
        amountPaise,
      });
    }
  });
});
