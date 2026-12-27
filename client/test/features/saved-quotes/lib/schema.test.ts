import { describe, expect, it } from "vitest";

import { quoteDetailsSchema, startingValues, toDetails } from "@/features/saved-quotes/lib/schema";
import { addDays, todayInIndia } from "@/lib/dates";
import { getQuoteForVariant } from "@/services/fairquote/testing/sample-pricing";

const check = getQuoteForVariant();
const values = { ...startingValues(check), name: "First offer" };
const problems = (over: object) =>
  quoteDetailsSchema
    .safeParse({ ...values, ...over })
    .error?.issues.map((issue) => issue.path[0]) ?? [];

describe("the save form", () => {
  it("ticks the charges with an amount, and none at ₹0", () => {
    const lines = check.lines.map((line, index) =>
      index === 0 ? { ...line, dealerAmount: 0 } : line,
    );
    const { listedLines } = startingValues({ ...check, lines });
    expect(listedLines).not.toContain(lines[0]?.id);
    expect(listedLines).toContain(lines[1]?.id);
  });

  it("wants a name, a day that has been, and an end after it", () => {
    expect(problems({})).toEqual([]);
    expect(problems({ name: " " })).toEqual(["name"]);
    expect(problems({ quotedOn: addDays(todayInIndia(), 1) })).toEqual(["quotedOn"]);
    expect(problems({ expiresOn: addDays(todayInIndia(), -1) })).toEqual(["expiresOn"]);
    expect(problems({ cash: "20,000" })).toEqual(["cash"]);
    expect(problems({ listedLines: [] })).toEqual(["listedLines"]);
  });

  it("takes the cash discount off, and the others only if the buyer qualifies", () => {
    const input = { ...values, cash: "20000", exchange: "40000", corporate: "" };
    expect(toDetails(input).discounts).toEqual([
      { kind: "cash", amount: 20_000, applies: true },
      { kind: "exchange", amount: 40_000, applies: false },
    ]);
  });
});
