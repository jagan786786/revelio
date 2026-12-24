import { expect, it } from "vitest";
import { summarizeQuote } from "../demo/demo-pricing";
import { getQuoteForVariant, getSampleQuote } from "./quote-audit.service";
it("pre-fills a quote for the chosen car", () => {
  const nexon = getQuoteForVariant("nexon-creative-plus");
  expect(nexon.fair.variantId).toBe("nexon-creative-plus");
  const nexonTotal = summarizeQuote(nexon.lines).dealerTotal;
  expect(nexonTotal).toBeLessThan(summarizeQuote(getSampleQuote().lines).dealerTotal);
});
