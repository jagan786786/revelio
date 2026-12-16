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

  it("takes live fair data only for the car on screen", () => {
    const template = getQuoteForVariant(initialState.quote.fair.variantId);
    expect(reducer(initialState, { type: "templateLoaded", quote: template }).quote).toEqual(
      template,
    );
    const otherCar = getQuoteForVariant("creta-sx-o");
    expect(reducer(initialState, { type: "templateLoaded", quote: otherCar })).toBe(initialState);
  });

  it("keeps what the buyer typed when live fair data arrives late", () => {
    const line = initialState.quote.lines.find((l) => l.id === "road-tax")!;
    const typed = reducer(initialState, { type: "amountChanged", lineId: line.id, amount: 5 });

    // The API's template: snake_case ids and a different fair on-road range.
    const live = getQuoteForVariant(initialState.quote.fair.variantId);
    const liveTemplate = {
      fair: { ...live.fair, fairLow: 1, fairHigh: 2 },
      lines: live.lines.map((l) => ({ ...l, id: l.id.replace(/-/g, "_"), fairAmount: 7 })),
    };
    const merged = reducer(typed, { type: "templateLoaded", quote: liveTemplate });

    expect(merged.quote.fair).toEqual(liveTemplate.fair);
    const roadTax = merged.quote.lines.find((l) => l.id === "road_tax");
    expect(roadTax?.dealerAmount).toBe(5); // the buyer's amount
    expect(roadTax?.fairAmount).toBe(7); // the live fair amount
    const untouched = merged.quote.lines.find((l) => l.id !== "road_tax");
    expect(untouched?.dealerAmount).toBe(
      liveTemplate.lines.find((l) => l.id === untouched?.id)?.dealerAmount,
    );
  });
});
