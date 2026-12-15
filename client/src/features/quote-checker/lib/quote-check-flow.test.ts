import { describe, expect, it } from "vitest";

import { initialState, reducer } from "./quote-check-flow";

describe("quote check flow", () => {
  it("edits an amount, confirms, and goes back to editing", () => {
    const line = initialState.quote.lines[0]!;
    const edited = reducer(initialState, { type: "amountChanged", lineId: line.id, amount: 123 });
    expect(edited.quote.lines[0]?.dealerAmount).toBe(123);

    const result = reducer(edited, { type: "confirmed" });
    expect(result.stage).toBe("result");
    expect(reducer(result, { type: "amountChanged", lineId: line.id, amount: 1 })).toBe(result);
    expect(reducer(result, { type: "edit" }).stage).toBe("entry");
  });
});
