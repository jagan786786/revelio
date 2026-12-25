import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/saved-quotes", () => ({
  discountLabel: { cash: "Discount", exchange: "Exchange bonus", corporate: "Corporate discount" },
  savedQuoteHref: (id: string) => `/saved-quotes?quote=${id}`,
}));

import { ComparisonBoard } from "@/features/quote-comparison/components/comparison-board";
import { parsePicks } from "@/features/quote-comparison/lib/picks";
import type { ComparedQuote, QuoteComparison } from "@/services/fairquote";

const quote = (over: Partial<ComparedQuote>): ComparedQuote => ({
  ...{ quoteId: "a", version: 1, name: "A", variantId: "creta", variantName: "Creta" },
  ...{ dealerName: null, pincode: "500084", ownerType: "individual", payment: "cash" },
  ...{ quotedOn: "2026-12-20", expiresOn: null, charges: 12_00_000, discount: 20_000 },
  ...{ conditional: [], payable: 11_80_000, excluded: [], rank: 1, more: 0 },
  ...over,
});
const comparison: QuoteComparison = {
  quotes: [
    quote({}),
    quote({
      ...{ quoteId: "b", name: "B", discount: 0, payable: 11_70_000, rank: null, more: null },
      excluded: [{ code: "missing_charges", charges: ["Insurance"] }],
      conditional: [{ kind: "exchange", amount: 40_000 }],
    }),
  ],
  rows: [
    { code: "insurance", label: "Insurance", amounts: [25_000, null], differs: false },
    { code: "handling", label: "Handling", amounts: [0, 5_000], differs: true },
  ],
};

describe("the comparison", () => {
  it("doesn't call an incomplete quote the lowest, and says what it leaves out", () => {
    render(<ComparisonBoard comparison={comparison} />);
    const [, a, b] = screen.getAllByRole("columnheader");
    expect(a).toHaveTextContent("Lowest");
    expect(b).toHaveTextContent("Not ranked");
    expect(b).toHaveTextContent("Leaves out Insurance");
    const cells = (name: RegExp) =>
      within(screen.getByRole("row", { name }))
        .getAllByRole("cell")
        .map((cell) => cell.textContent);
    expect(cells(/^Insurance/)).toEqual(["₹25,000", "Not on the quote"]);
    expect(cells(/^Handling/)).toEqual(["₹0", "₹5,000"]);
    expect(cells(/^Only if you qualify/)).toEqual(["None", "Exchange bonus ₹40,000"]);
  });

  it("reads the address, and leaves out what isn't a quote", () => {
    const id = "0a1b2c3d-0000-4000-8000-000000000001";
    expect(parsePicks(`${id}:2,nonsense,${id}:0,${id}:12`)).toEqual([
      { quoteId: id, version: 2 },
      { quoteId: id, version: 12 },
    ]);
    expect(parsePicks(null)).toEqual([]);
  });
});
