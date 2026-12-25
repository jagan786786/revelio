import type { FairPriceInput } from "../pricing/pricing.types";
import type { QuoteCheck } from "../quote-audit/quote-audit.types";

export const DISCOUNT_KINDS = ["cash", "exchange", "corporate"] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number];
/** `applies`: taken off. Always for cash; for the others once the buyer says they qualify. */
export type QuoteDiscount = { kind: DiscountKind; amount: number; applies: boolean };

/** What the buyer adds to an audited quote to keep it. Rupees. */
export type QuoteDetails = {
  name: string;
  dealerName: string | null;
  quotedOn: string;
  expiresOn: string | null;
  discounts: QuoteDiscount[];
  /** The lines written on the dealer's paper, ₹0 ones included. The others are missing from it. */
  listedLines: string[];
};

export type SavedQuoteSummary = FairPriceInput & {
  id: string;
  name: string;
  variantName: string;
  dealerName: string | null;
  quotedOn: string;
  expiresOn: string | null;
  currentVersion: number;
  payable: number;
  complete: boolean;
};
export type SavedQuotesPage = { quotes: SavedQuoteSummary[]; nextAfter: string | null };

export type SavedQuote = {
  id: string;
  name: string;
  variantName: string;
  currentVersion: number;
  versions: { version: number; createdAt: string; payable: number }[];
  /** The version on screen. */
  version: number;
  savedAt: string;
  /** The audit as it was when this version was saved. */
  check: QuoteCheck;
  details: QuoteDetails;
  payable: number;
  /** Charges the quote leaves out, by name. */
  missing: string[];
};
