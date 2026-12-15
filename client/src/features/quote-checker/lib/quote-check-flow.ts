import { getQuoteForVariant, type QuoteCheck } from "@/services/fairquote";

/**
 * The quote checker as a state machine: entry (typing amounts) → result (audited), and back.
 * Pure: no React, so every transition is unit-tested.
 */
export type State = { stage: "entry"; quote: QuoteCheck } | { stage: "result"; quote: QuoteCheck };

export type Action =
  | { type: "variantChanged"; variantId: string }
  | { type: "amountChanged"; lineId: string; amount: number }
  | { type: "confirmed" }
  | { type: "edit" };

export const initialState: State = { stage: "entry", quote: getQuoteForVariant() };

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "variantChanged":
      // A different car has different charges, so start from that car's typical quote.
      return { stage: "entry", quote: getQuoteForVariant(action.variantId) };
    case "amountChanged":
      if (state.stage !== "entry") return state;
      return {
        ...state,
        quote: {
          ...state.quote,
          lines: state.quote.lines.map((line) =>
            line.id === action.lineId ? { ...line, dealerAmount: action.amount } : line,
          ),
        },
      };
    case "confirmed":
      return { stage: "result", quote: state.quote };
    case "edit":
      return { stage: "entry", quote: state.quote };
  }
}
