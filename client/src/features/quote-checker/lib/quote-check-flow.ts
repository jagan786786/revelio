import {
  getQuoteForVariant,
  type FairPriceInput,
  type PriceLine,
  type Purchase,
  type QuoteCheck,
} from "@/services/fairquote";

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
  /**
   * The purchase the buyer was looking at elsewhere, which may arrive after the page. Amounts
   * already typed are for the car on screen, so then the car stays.
   */
  | { type: "purchaseCarried"; purchase: FairPriceInput }
  /** Who buys, where or how changed: so do the fair amounts, but not the typed ones. */
  | { type: "purchaseChanged"; purchase: Partial<Purchase> }
  | { type: "amountChanged"; lineId: string; amount: number }
  /** Live fair data for the car on screen (the API's template). */
  | { type: "templateLoaded"; quote: QuoteCheck }
  /**
   * The audited quote (the server's fair amounts when the API is live) and the quote it was
   * asked for. If the buyer has changed anything since, it answers an old question.
   */
  | { type: "confirmed"; quote: QuoteCheck; submitted: QuoteCheck }
  | { type: "edit" }
  /** A saved quote, opened again to change it. */
  | { type: "restored"; quote: QuoteCheck };

export const initialState: State = { stage: "entry", quote: getQuoteForVariant(), typed: {} };

/**
 * One key per charge, whatever its source: demo line ids are kebab-case ("road-tax") and
 * the API's are snake_case ("road_tax").
 */
export const lineKey = (lineId: string) => lineId.replace(/-/g, "_");

const purchaseOf = ({ fair: { pincode, ownerType, payment } }: QuoteCheck): Purchase => ({
  pincode,
  ownerType,
  payment,
});

/** Whether two quotes are for the same car, buyer, place and payment. */
export const sameQuestion = ({ fair: a }: QuoteCheck, { fair: b }: QuoteCheck) =>
  a.variantId === b.variantId &&
  a.pincode === b.pincode &&
  a.ownerType === b.ownerType &&
  a.payment === b.payment;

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

const withoutVerdict = (line: PriceLine): PriceLine => ({ ...line, overcharge: undefined });

/** An audited quote, to change: every amount on it counts as the buyer's own. */
const toEntry = (quote: QuoteCheck): State => ({
  stage: "entry",
  // The server's verdicts were on those amounts; from here on they can change.
  quote: { ...quote, lines: quote.lines.map(withoutVerdict) },
  typed: Object.fromEntries(quote.lines.map((line) => [lineKey(line.id), line.dealerAmount])),
});

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "variantChanged":
      // A different car has different charges, so start from that car's typical quote.
      return {
        stage: "entry",
        quote: getQuoteForVariant(action.variantId, purchaseOf(state.quote)),
        typed: {},
      };
    case "purchaseCarried": {
      if (state.stage !== "entry") return state;
      const { variantId, ...purchase } = action.purchase;
      const typing = Object.keys(state.typed).length > 0;
      const quote = getQuoteForVariant(typing ? state.quote.fair.variantId : variantId, purchase);
      return sameQuestion(quote, state.quote)
        ? state
        : { ...state, quote: mergeTyped(quote, state.typed) };
    }
    case "purchaseChanged": {
      if (state.stage !== "entry") return state;
      const { variantId } = state.quote.fair;
      const quote = getQuoteForVariant(variantId, {
        ...purchaseOf(state.quote),
        ...action.purchase,
      });
      return sameQuestion(quote, state.quote)
        ? state
        : { ...state, quote: mergeTyped(quote, state.typed) };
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
      if (state.stage !== "entry" || state.quote !== action.submitted) return state;
      return { stage: "result", quote: action.quote };
    case "edit":
      return toEntry(state.quote);
    case "restored":
      return toEntry(action.quote);
  }
}
