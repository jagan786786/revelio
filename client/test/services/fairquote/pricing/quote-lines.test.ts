import {
  groupByBucket,
  overchargeFor,
  summarizeQuote,
} from "@/services/fairquote/pricing/quote-lines";
import { calculateFairPrice, getSampleQuote } from "@/services/fairquote/testing/sample-pricing";
import { describe, expect, it } from "vitest";

describe("summarizeQuote", () => {
  it("flags only lines above the fair amount and sums the overcharge", () => {
    const { lines } = getSampleQuote();
    const summary = summarizeQuote(lines);
    expect(summary.flaggedLines.map((line) => line.id)).toEqual([
      "insurance",
      "accessories",
      "handling",
    ]);
    expect(summary.overcharge).toBe(
      summary.flaggedLines.reduce((sum, line) => sum + overchargeFor(line), 0),
    );
    expect(summary.dealerTotal).toBe(lines.reduce((sum, line) => sum + line.dealerAmount, 0));
  });

  it("treats any amount in the insurance range as fair, like the API", () => {
    const insurance = getSampleQuote().lines.find((line) => line.id === "insurance")!;
    const over = (dealerAmount: number) => overchargeFor({ ...insurance, dealerAmount });
    const high = insurance.fairHigh!;
    expect(insurance.fairAmount).toBeLessThan(high);
    expect([insurance.fairAmount + 501, high, high + 500].map(over)).toEqual([0, 0, 0]);
    expect(over(high + 501)).toBe(501);
    // After an audit the server's figure stands, whatever rounding to rupees would say.
    expect(overchargeFor({ ...insurance, dealerAmount: high + 500, overcharge: 500 })).toBe(500);
  });

  it("ignores rounding differences under ₹500", () => {
    const line = { ...getSampleQuote().lines[0]!, dealerAmount: 1_525_400, fairAmount: 1_525_000 };
    expect(overchargeFor(line)).toBe(0);
  });
});

describe("groupByBucket", () => {
  it("orders buckets fixed → range → optional", () => {
    expect(groupByBucket(calculateFairPrice().lines).map((group) => group.bucket)).toEqual([
      "fixed",
      "range",
      "optional",
    ]);
  });
});
