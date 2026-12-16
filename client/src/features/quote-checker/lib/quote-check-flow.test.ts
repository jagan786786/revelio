import { describe, expect, it } from "vitest";

import { getQuoteForVariant } from "@/services/fairquote";
import { initialState, reducer } from "./quote-check-flow";

describe("quote check flow", () => {
  it("edits an amount, confirms with the audited quote, and goes back to editing", () => {
    const line = initialState.quote.lines[0]!;
    const edited = reducer(initialState, { type: "amountChanged", lineId: line.id, amount: 123 });
    expect(edited.quote.lines[0]?.dealerAmount).toBe(123);

    const audited = { ...edited.quote, lines: edited.quote.lines.map((l) => ({ ...l })) };
    const result = reducer(edited, { type: "confirmed", quote: audited });
    expect(result).toEqual({ stage: "result", quote: audited });
    expect(reducer(result, { type: "amountChanged", lineId: line.id, amount: 1 })).toBe(result);
    expect(reducer(result, { type: "edit" }).stage).toBe("entry");
  });

  it("takes a live template only for the same car and before the buyer types", () => {
    const template = getQuoteForVariant(initialState.quote.fair.variantId);
    expect(reducer(initialState, { type: "templateLoaded", quote: template }).quote).toBe(template);

    const otherCar = getQuoteForVariant("creta-sx-o");
    expect(reducer(initialState, { type: "templateLoaded", quote: otherCar })).toBe(initialState);

    const line = initialState.quote.lines[0]!;
    const typed = reducer(initialState, { type: "amountChanged", lineId: line.id, amount: 5 });
    expect(reducer(typed, { type: "templateLoaded", quote: template })).toBe(typed);
  });
});
