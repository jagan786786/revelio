import { describe, expect, it } from "vitest";
import type { ApiQuoteAudit } from "@/services/fairquote/quote-audit/quote-audit.api";
import { toAuditCode, toAuditedQuote } from "@/services/fairquote/quote-audit/quote-audit.mapper";
import { toFairPrice } from "@/services/fairquote/pricing/pricing.mapper";
import { tharResponse } from "@/services/fairquote/pricing/testing/fair-price";
import type { PriceLine } from "@/services/fairquote/pricing/pricing.types";
import type { QuoteCheck } from "@/services/fairquote/quote-audit/quote-audit.types";

const fair = toFairPrice(tharResponse, "500084");

/** What the buyer typed: the fair price with the dealer's own amounts on top. */
function typedQuote(amounts: Record<string, number> = {}): QuoteCheck {
  return {
    fair,
    lines: fair.lines.map((line) => ({
      ...line,
      dealerAmount: amounts[line.id] ?? line.dealerAmount,
    })),
  };
}

const auditResponse = (lines: ApiQuoteAudit["lines"] = []): ApiQuoteAudit => ({
  lines,
  fairPrice: tharResponse,
});

const lineOf = (quote: QuoteCheck, id: string): PriceLine => {
  const line = quote.lines.find((candidate) => candidate.id === id);
  if (!line) throw new Error(`no ${id} line`);
  return line;
};

describe("toAuditCode", () => {
  it.each([
    ["road-tax", "road_tax"],
    ["road_tax", "road_tax"],
    ["ex-showroom", "ex_showroom"],
    ["extended-warranty", "extended_warranty"],
  ])("reads the app's %s as the API's %s", (lineId, code) => {
    expect(toAuditCode(lineId)).toBe(code);
  });

  it("has no code for a line the API does not audit", () => {
    expect(toAuditCode("logistics")).toBeNull();
    expect(toAuditCode("")).toBeNull();
  });
});

describe("toAuditedQuote", () => {
  it("takes the fair price from the answer, not from the page", () => {
    const audited = toAuditedQuote(auditResponse(), typedQuote());

    expect(audited.fair.fairLow).toBe(18_27_223);
    expect(audited.fair.fairHigh).toBe(18_33_323);
    expect(audited.fair.variant.name).toBe("Mahindra Thar LX 4WD AT");
  });

  it("keeps the amounts the buyer typed", () => {
    const audited = toAuditedQuote(auditResponse(), typedQuote({ road_tax: 3_00_000 }));

    expect(lineOf(audited, "road_tax").dealerAmount).toBe(3_00_000);
  });

  it("marks what the server says is above fair", () => {
    const audited = toAuditedQuote(
      auditResponse([{ code: "road_tax", overchargePaise: 25_500_00 }]),
      typedQuote({ road_tax: 3_00_000 }),
    );

    expect(lineOf(audited, "road_tax").overcharge).toBe(25_500);
  });

  it("says nothing is above fair on a line the server did not flag", () => {
    const audited = toAuditedQuote(auditResponse(), typedQuote());

    expect(lineOf(audited, "road_tax").overcharge).toBe(0);
    expect(lineOf(audited, "insurance").overcharge).toBe(0);
  });

  it("quotes ₹0 for a charge that is new since the page loaded", () => {
    const withoutCess: QuoteCheck = {
      fair,
      lines: fair.lines.filter((line) => line.id !== "road_safety_cess"),
    };

    const audited = toAuditedQuote(auditResponse(), withoutCess);

    expect(lineOf(audited, "road_safety_cess").dealerAmount).toBe(0);
    expect(lineOf(audited, "road_safety_cess").fairAmount).toBe(5_000);
  });

  it("keeps a charge the buyer was quoted that is no longer due, at ₹0 fair", () => {
    const quote = typedQuote();
    const withLogistics: QuoteCheck = {
      fair,
      lines: [
        ...quote.lines,
        {
          id: "logistics",
          label: "Logistics",
          dealerAmount: 12_000,
          fairAmount: 12_000,
          bucket: "optional",
          source: "Dealer proforma",
          explanation: "Charged by the dealer.",
        },
      ],
    };

    const audited = toAuditedQuote(auditResponse(), withLogistics);

    expect(lineOf(audited, "logistics")).toMatchObject({ dealerAmount: 12_000, fairAmount: 0 });
  });

  it("drops a line the buyer was never charged for and that is no longer due", () => {
    const quote = typedQuote();
    const withZeroExtra: QuoteCheck = {
      fair,
      lines: [
        ...quote.lines,
        {
          id: "logistics",
          label: "Logistics",
          dealerAmount: 0,
          fairAmount: 0,
          bucket: "optional",
          source: "Dealer proforma",
          explanation: "Charged by the dealer.",
        },
      ],
    };

    expect(
      toAuditedQuote(auditResponse(), withZeroExtra).lines.map((line) => line.id),
    ).not.toContain("logistics");
  });

  it("lists the fair price's own lines first, in its order", () => {
    const audited = toAuditedQuote(auditResponse(), typedQuote());

    expect(audited.lines.slice(0, fair.lines.length).map((line) => line.id)).toEqual(
      fair.lines.map((line) => line.id),
    );
  });
});
