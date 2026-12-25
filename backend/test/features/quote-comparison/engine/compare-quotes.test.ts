import { describe, expect, it } from "vitest";
import { compareQuotes } from "../../../../src/features/quote-comparison/engine/compare-quotes.js";
import type { ComparableQuote } from "../../../../src/features/quote-comparison/index.js";

const lakh = (rupees: number) => rupees * 100;
const TODAY = "2026-12-25";
const INSURANCE = { code: "insurance", label: "Insurance" };

function quote(name: string, lines: Record<string, number>, over: Partial<ComparableQuote> = {}) {
  const amounts = Object.entries(lines).map(([code, rupees]) => ({
    ...{ code, label: code === "insurance" ? "Insurance" : code },
    amountPaise: lakh(rupees),
  }));
  const discounts = over.discounts ?? [];
  const off = discounts.reduce((sum, d) => sum + (d.applies ? d.amountPaise : 0), 0);
  return {
    ...{ quoteId: name, version: 1, name, variantId: "creta", variantName: "Creta" },
    ...{ dealerName: name, pincode: "500084", ownerType: "individual", paymentMode: "cash" },
    ...{ quotedOn: "2026-12-20", expiresOn: null, lines: amounts, discounts, missing: [] },
    payablePaise: amounts.reduce((sum, line) => sum + line.amountPaise, 0) - off,
    ...over,
  } as ComparableQuote;
}
const cash = (rupees: number) => ({ kind: "cash", amountPaise: lakh(rupees), applies: true });

describe("compareQuotes", () => {
  // The example of the requirements document.
  const a = quote(
    "A",
    { ex_showroom: 11_75_000, insurance: 25_000 },
    { discounts: [cash(20_000)] },
  );

  it("leaves a quote without insurance out of the ranking, and says why", () => {
    const b = quote("B", { ex_showroom: 11_70_000 }, { missing: [INSURANCE] });
    const { quotes, rows } = compareQuotes([a, b], TODAY);
    expect(quotes[0]).toMatchObject({ payablePaise: lakh(11_80_000), rank: 1, morePaise: 0 });
    expect(quotes[1]).toMatchObject({
      rank: null,
      morePaise: null,
      excluded: [{ code: "missing_charges", charges: ["Insurance"] }],
    });
    expect(rows.find((row) => row.code === "insurance")?.amountsPaise).toEqual([
      lakh(25_000),
      null,
    ]);
  });

  it("with ₹25,000 insurance B is ₹11,95,000, so A costs ₹15,000 less", () => {
    const b = quote("B", { ex_showroom: 11_70_000, insurance: 25_000 });
    const { quotes } = compareQuotes([b, a], TODAY);
    expect(quotes.map((q) => [q.name, q.rank, q.morePaise])).toEqual([
      ["B", 2, lakh(15_000)],
      ["A", 1, 0],
    ]);
    expect(quotes[1]?.discountPaise).toBe(lakh(20_000)); // once
  });

  it("keeps ₹0 and not listed apart", () => {
    const free = quote("F", { ex_showroom: 100, handling: 0 });
    const silent = quote("S", { ex_showroom: 100 });
    const { rows } = compareQuotes([free, silent], TODAY);
    expect(rows).toEqual([
      { code: "ex_showroom", label: "ex_showroom", amountsPaise: [10_000, 10_000], differs: false },
      { code: "handling", label: "handling", amountsPaise: [0, null], differs: false },
    ]);
  });

  it("shows an exchange bonus apart until the buyer says it applies", () => {
    const bonus = { kind: "exchange", amountPaise: lakh(40_000), applies: false };
    const x = quote("X", { ex_showroom: 12_00_000 }, { discounts: [bonus] });
    const { quotes } = compareQuotes([x, a], TODAY);
    expect(quotes[0]).toMatchObject({
      payablePaise: lakh(12_00_000),
      discountPaise: 0,
      conditional: [{ kind: "exchange", amountPaise: lakh(40_000) }],
      rank: 2,
    });
  });

  it("excludes an expired quote from the day after its last", () => {
    const last = quote("L", { ex_showroom: 100 }, { expiresOn: TODAY });
    const gone = quote("G", { ex_showroom: 90 }, { expiresOn: "2026-12-24" });
    const { quotes } = compareQuotes([last, gone], TODAY);
    expect(quotes[0]?.rank).toBe(1);
    expect(quotes[1]?.excluded).toEqual([{ code: "expired", on: "2026-12-24" }]);
  });

  it.each([
    ["different_car", { variantId: "venue" }],
    ["different_pincode", { pincode: "500001" }],
    ["different_owner", { ownerType: "company" as const }],
    ["different_payment", { paymentMode: "loan" as const }],
  ])("excludes %s", (code, over) => {
    const { quotes } = compareQuotes([a, quote("O", { ex_showroom: 1 }, over)], TODAY);
    expect(quotes[1]).toMatchObject({ rank: null, excluded: [{ code }] });
    expect(quotes[0]?.morePaise).toBe(0); // the cheaper one doesn't count
  });

  it("gives equal totals the same place", () => {
    const same = [1, 2, 3].map((n) => quote(`Q${String(n)}`, { ex_showroom: n === 3 ? 200 : 100 }));
    expect(compareQuotes(same, TODAY).quotes.map((q) => q.rank)).toEqual([1, 1, 3]);
  });
});
