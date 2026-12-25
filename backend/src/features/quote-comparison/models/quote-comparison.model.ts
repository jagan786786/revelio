/** MODEL: two to four of a buyer's saved versions, side by side. Integer paise. */
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";
import type { IsoDate } from "../../../shared/utils/types.js";

export type QuotePick = { quoteId: string; version: number };

/** What the comparison needs of a saved version. */
export type ComparableQuote = QuotePick & {
  name: string;
  variantId: string;
  variantName: string;
  dealerName: string | null;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  quotedOn: IsoDate;
  expiresOn: IsoDate | null;
  lines: { code: string; label: string; amountPaise: number }[];
  discounts: { kind: string; amountPaise: number; applies: boolean }[];
  missing: { code: string; label: string }[];
  payablePaise: number;
};

/** Why a quote has no place in the ranking. The others are measured by the first one picked. */
export type ExclusionReason =
  | { code: "missing_charges"; charges: string[] }
  | { code: "expired"; on: IsoDate }
  | { code: "different_car" | "different_pincode" | "different_owner" | "different_payment" };

export type ComparedQuote = Omit<ComparableQuote, "lines" | "discounts" | "missing"> & {
  chargesPaise: number;
  /** Taken off already. */
  discountPaise: number;
  /** Not taken off: only if the buyer qualifies. */
  conditional: { kind: string; amountPaise: number }[];
  excluded: ExclusionReason[];
  /** 1 = lowest; null when excluded. Equal totals share a rank. */
  rank: number | null;
  /** More than the lowest one ranked; null when excluded. */
  morePaise: number | null;
};

export type ComparisonRow = {
  code: string;
  label: string;
  /** In the order of `quotes`. Null = not on that quote, which isn't the same as ₹0. */
  amountsPaise: (number | null)[];
  /** The amounts that are there aren't all the same. */
  differs: boolean;
};

export type QuoteComparison = { asOf: IsoDate; quotes: ComparedQuote[]; rows: ComparisonRow[] };

/** PORT: the caller's own saved versions (met by saved-quotes, container.ts). Throws if not theirs. */
export interface OwnedQuoteReader {
  read(userId: string, pick: QuotePick): Promise<ComparableQuote>;
}
