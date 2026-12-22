import { describe, expect, it } from "vitest";

import { getSampleQuote } from "@/services/fairquote";
import { buildNegotiationPack, packSourceNote } from "./build-pack";

describe("buildNegotiationPack", () => {
  it("adds a script line for every flagged charge with guidance", () => {
    const pack = buildNegotiationPack(getSampleQuote());
    for (const line of pack.summary.flaggedLines) {
      if (line.whatToSay) expect(pack.script).toContain(line.whatToSay);
    }
    expect(pack.bestShowroom?.name).toBe("Sri Venkateshwara Motors");
  });

  it("keeps a short script when the quote has nothing to flag", () => {
    const quote = getSampleQuote();
    const fairQuote = {
      ...quote,
      lines: quote.lines.map((line) => ({ ...line, dealerAmount: line.fairAmount })),
    };
    const pack = buildNegotiationPack(fairQuote);
    expect(pack.summary.flaggedLines).toHaveLength(0);
    expect(pack.script).toHaveLength(3);
  });
});

describe("packSourceNote", () => {
  it("says sample, live or demo, honestly", () => {
    expect(packSourceNote({ live: true, usingSample: true })).toMatch(/^Sample quote/);
    expect(packSourceNote({ live: true, usingSample: false })).toMatch(/Telangana price rules/);
    expect(packSourceNote({ live: false, usingSample: false })).toMatch(/^Demo estimates/);
  });
});
