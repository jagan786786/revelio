import { getQuoteForVariant, type OwnerType, type QuoteCheck } from "@/services/fairquote";

/**
 * The quote checker as a state machine: entry (typing amounts) → result (audited), and back.
 * Pure: no React, so every transition is unit-tested.
 */

/** Amounts the buyer typed, by line. Kept so live fair data can arrive without losing them. */
type Typed = Readonly<Record<string, number>>;

export type State =
  { stage: "entry"; quote: QuoteCheck; typed: Typed } | { stage: "result"; quote: QuoteCheck };

export type Action =
  | { type: "variantChanged"; variantId: string }
  /** A second car or a company pays more road tax: the fair amounts change, not the typed. */
  | { type: "ownerTypeChanged"; ownerType: OwnerType }
  | { type: "amountChanged"; lineId: string; amount: number }
  /** Live fair data for the car on screen (the API's template). */
  | { type: "templateLoaded"; quote: QuoteCheck }
  /** Carries the audited quote (the server's fair amounts when the API is live). */
  | { type: "confirmed"; quote: QuoteCheck }
  | { type: "edit" };

export const initialState: State = { stage: "entry", quote: getQuoteForVariant(), typed: {} };

/**
 * One key per charge, whatever its source: demo line ids are kebab-case ("road-tax") and
 * the API's are snake_case ("road_tax").
 */
export const lineKey = (lineId: string) => lineId.replace(/-/g, "_");

/** Whether two quotes are for the same car and kind of buyer. */
export const sameQuestion = (a: QuoteCheck, b: QuoteCheck) =>
  a.fair.variantId === b.fair.variantId && a.fair.ownerType === b.fair.ownerType;

/** The template's lines and fair data, with the buyer's typed amounts laid over it. */
export function mergeTyped(template: QuoteCheck, typed: Typed): QuoteCheck {
  return {
    ...template,
    lines: template.lines.map((line) => {
      const amount = typed[lineKey(line.id)];
      return amount === undefined ? line : { ...line, dealerAmount: amount };
    }),
  };
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "variantChanged":
      // A different car has different charges, so start from that car's typical quote.
      return {
        stage: "entry",
        quote: getQuoteForVariant(action.variantId, state.quote.fair.ownerType),
        typed: {},
      };
    case "ownerTypeChanged": {
      if (state.stage !== "entry" || action.ownerType === state.quote.fair.ownerType) return state;
      const quote = getQuoteForVariant(state.quote.fair.variantId, action.ownerType);
      return { ...state, quote: mergeTyped(quote, state.typed) };
    }
    case "templateLoaded":
      // Only for the car on screen. Live fair data replaces the demo's; amounts the buyer
      // already typed stay as typed.
      if (state.stage !== "entry") return state;
      if (!sameQuestion(action.quote, state.quote)) return state;
      return { ...state, quote: mergeTyped(action.quote, state.typed) };
    case "amountChanged":
      if (state.stage !== "entry") return state;
      return {
        ...state,
        typed: { ...state.typed, [lineKey(action.lineId)]: action.amount },
        quote: {
          ...state.quote,
          lines: state.quote.lines.map((line) =>
            line.id === action.lineId ? { ...line, dealerAmount: action.amount } : line,
          ),
        },
      };
    case "confirmed":
      return { stage: "result", quote: action.quote };
    case "edit":
      // Every amount on the confirmed quote now counts as the buyer's own.
      return {
        stage: "entry",
        quote: state.quote,
        typed: Object.fromEntries(
          state.quote.lines.map((line) => [lineKey(line.id), line.dealerAmount]),
        ),
      };
  }
}
