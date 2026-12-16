import { getQuoteForVariant, type QuoteCheck } from "@/services/fairquote";

/**
 * The quote checker as a state machine: entry (typing amounts) → result (audited), and back.
 * Pure: no React, so every transition is unit-tested.
 */
export type State =
  /** `edited`: the buyer has typed an amount, so a late-arriving template must not overwrite it. */
  { stage: "entry"; quote: QuoteCheck; edited: boolean } | { stage: "result"; quote: QuoteCheck };

export type Action =
  | { type: "variantChanged"; variantId: string }
  | { type: "amountChanged"; lineId: string; amount: number }
  | { type: "templateLoaded"; quote: QuoteCheck }
  /** Carries the audited quote (the server's fair amounts when the API is live). */
  | { type: "confirmed"; quote: QuoteCheck }
  | { type: "edit" };

export const initialState: State = { stage: "entry", quote: getQuoteForVariant(), edited: false };

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "variantChanged":
      // A different car has different charges, so start from that car's typical quote.
      return { stage: "entry", quote: getQuoteForVariant(action.variantId), edited: false };
    case "templateLoaded":
      // Only for the car on screen, and only before the buyer starts typing.
      if (state.stage !== "entry" || state.edited) return state;
      if (action.quote.fair.variantId !== state.quote.fair.variantId) return state;
      return { ...state, quote: action.quote };
    case "amountChanged":
      if (state.stage !== "entry") return state;
      return {
        ...state,
        edited: true,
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
      return { stage: "entry", quote: state.quote, edited: true };
  }
}
