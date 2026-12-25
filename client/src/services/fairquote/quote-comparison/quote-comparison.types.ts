import type { FairPriceInput } from "../pricing/pricing.types";
import type { DiscountKind } from "../saved-quotes/saved-quotes.types";

export type QuotePick = { quoteId: string; version: number };

export type ExclusionReason =
  | { code: "missing_charges"; charges: string[] }
  | { code: "expired"; on: string }
  | { code: "different_car" | "different_pincode" | "different_owner" | "different_payment" };

/** Rupees. */
export type ComparedQuote = QuotePick &
  FairPriceInput & {
    name: string;
    variantName: string;
    dealerName: string | null;
    quotedOn: string;
    expiresOn: string | null;
    charges: number;
    discount: number;
    conditional: { kind: DiscountKind; amount: number }[];
    payable: number;
    excluded: ExclusionReason[];
    rank: number | null;
    /** More than the lowest one ranked. */
    more: number | null;
  };

export type QuoteComparison = {
  quotes: ComparedQuote[];
  /** Null = not on that quote. */
  rows: { code: string; label: string; amounts: (number | null)[]; differs: boolean }[];
};
