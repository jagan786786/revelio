import { describe, expect, it } from "vitest";

import { getSampleQuote } from "@/services/fairquote/testing/sample-pricing";
import { getSampleComparison } from "@/services/fairquote/testing/sample-showrooms";
import { buildNegotiationPack } from "@/features/negotiation-pack/lib/build-pack";

describe("buildNegotiationPack", () => {
  it("adds a script line for every flagged charge with guidance", () => {
    const pack = buildNegotiationPack(getSampleQuote(), null);
    for (const line of pack.summary.flaggedLines) {
      if (line.whatToSay) expect(pack.script).toContain(line.whatToSay);
    }
  });

  it("mentions the showroom it is given, at what the buyer pays, and none otherwise", () => {
    const [showroom] = getSampleComparison().showrooms;
    const lowest = { ...showroom!, name: "Kukatpally Auto", price: 18_36_600, valuePrice: 1 };
    expect(buildNegotiationPack(getSampleQuote(), lowest).shareText).toContain(
      "Lowest nearby: ₹18,36,600 · Kukatpally Auto",
    );
    expect(buildNegotiationPack(getSampleQuote(), null).shareText).not.toContain("nearby");
  });

  it("keeps a short script when the quote has nothing to flag", () => {
    const quote = getSampleQuote();
    const fairQuote = {
      ...quote,
      lines: quote.lines.map((line) => ({ ...line, dealerAmount: line.fairAmount })),
    };
    const pack = buildNegotiationPack(fairQuote, null);
    expect(pack.summary.flaggedLines).toHaveLength(0);
    expect(pack.script).toHaveLength(3);
  });
});
