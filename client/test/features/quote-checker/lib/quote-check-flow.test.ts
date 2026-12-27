import { describe, expect, it } from "vitest";

import { getQuoteForVariant } from "@/services/fairquote/testing/sample-pricing";
import {
  initialState as blank,
  reducer,
  type Action,
  type State,
} from "@/features/quote-checker/lib/quote-check-flow";

/** The page once the first car's fair amounts are here. */
const initialState: State = { stage: "entry", quote: getQuoteForVariant(), typed: {} };

describe("quote check flow", () => {
  it("starts with nothing: no car, no place and no amount", () => {
    expect(blank.quote.lines).toEqual([]);
    expect(blank.quote.fair).toMatchObject({ variantId: "", pincode: "", fairLow: 0 });
  });

  it("edits an amount, confirms with the audited quote, and goes back to editing", () => {
    const line = initialState.quote.lines[0]!;
    const edited = reducer(initialState, { type: "amountChanged", lineId: line.id, amount: 123 });
    expect(edited.quote.lines[0]?.dealerAmount).toBe(123);

    const audited = { ...edited.quote, lines: edited.quote.lines.map((l) => ({ ...l })) };
    const result = reducer(edited, {
      type: "confirmed",
      quote: audited,
      submitted: edited.quote,
    });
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

  it("keeps what the buyer typed when they say it is a second car, and raises the fair tax", () => {
    const typed = reducer(initialState, {
      type: "amountChanged",
      lineId: "road-tax",
      amount: 305_000,
    });
    const second = reducer(typed, {
      type: "purchaseChanged",
      purchase: { ownerType: "individual_additional" },
    });
    expect(second.quote.fair.ownerType).toBe("individual_additional");
    const template = getQuoteForVariant(undefined, { ownerType: "individual_additional" });
    const priced = reducer(second, { type: "templateLoaded", quote: template });
    expect(priced.quote.lines.find((line) => line.id === "road-tax")).toMatchObject({
      dealerAmount: 305_000,
      fairAmount: 305_000,
    });
    // A first-car answer that arrives late is for another question.
    expect(reducer(second, { type: "templateLoaded", quote: getQuoteForVariant() })).toBe(second);
  });

  it("ignores an audit of a quote the buyer has changed since", () => {
    const submitted = initialState.quote;
    const late = { type: "confirmed" as const, quote: getQuoteForVariant(), submitted };
    const changes: Action[] = [
      { type: "purchaseChanged", purchase: { ownerType: "company" } },
      { type: "variantChanged", variantId: "creta-sx-o" },
      { type: "amountChanged", lineId: "handling", amount: 1 },
    ];
    for (const change of changes) {
      const changed = reducer(initialState, change);
      expect(reducer(changed, late)).toBe(changed);
    }
  });

  it("asks about a cash purchase in another pincode, with no amount left from the last one", () => {
    const purchase = { pincode: "560034", payment: "cash" as const };
    const { quote } = reducer(initialState, { type: "purchaseChanged", purchase });
    expect(quote.fair).toMatchObject({ ...purchase, ownerType: "individual" });
    expect(quote.lines).toEqual([]);
    // Another car keeps the purchase.
    const other = reducer(
      { stage: "entry", quote, typed: {} },
      { type: "variantChanged", variantId: "creta-sx-o" },
    );
    expect(other.quote.fair).toMatchObject(purchase);
  });

  it("keeps the car and the amounts of a buyer who is already typing", () => {
    const typed = reducer(initialState, { type: "amountChanged", lineId: "handling", amount: 9 });
    const { fair } = getQuoteForVariant("creta-sx-o", { ownerType: "company" });
    const purchase = { ...fair, payment: "cash" as const };
    const { quote } = reducer(typed, { type: "purchaseCarried", purchase });
    expect(quote.fair).toMatchObject({ variantId: "thar-lx-4wd-at", ownerType: "company" });
    const template = getQuoteForVariant("thar-lx-4wd-at", {
      ...{ ownerType: "company", payment: "cash" },
    });
    const priced = reducer(
      { stage: "entry", quote, typed: { handling: 9 } },
      { type: "templateLoaded", quote: template },
    );
    expect(priced.quote.lines.find((line) => line.id === "handling")?.dealerAmount).toBe(9);
    const untouched = reducer(initialState, { type: "purchaseCarried", purchase });
    expect(untouched.quote.fair).toMatchObject({ variantId: "creta-sx-o", payment: "cash" });
  });

  it("drops the server's verdicts when the buyer goes back to change the amounts", () => {
    const quote = {
      ...initialState.quote,
      lines: initialState.quote.lines.map((line) => ({ ...line, overcharge: 1 })),
    };
    const editing = reducer({ stage: "result", quote }, { type: "edit" });
    expect(editing.quote.lines.every((line) => line.overcharge === undefined)).toBe(true);
  });
});

describe("a saved quote opened again", () => {
  it("keeps every amount on it, ₹0 too, when the live fair prices arrive", () => {
    const template = getQuoteForVariant();
    const saved = {
      ...template,
      lines: template.lines.map((line, index) => ({
        ...line,
        dealerAmount: index === 0 ? 0 : 777,
        overcharge: 5,
      })),
    };
    const open = reducer(initialState, { type: "restored", quote: saved });
    expect(open.stage).toBe("entry");
    const after = reducer(open, { type: "templateLoaded", quote: template });
    expect(after.quote.lines.map((line) => line.dealerAmount)).toEqual(
      saved.lines.map((line) => line.dealerAmount),
    );
    expect(after.quote.lines.every((line) => line.overcharge === undefined)).toBe(true);
  });
});
