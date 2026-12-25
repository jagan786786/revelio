/**
 * MODEL: a dealer's quote the buyer saved, and its versions. Plain data, no I/O. Integer paise.
 * A version is never changed: an edit, or a check against newer prices, is the next one.
 */
import type { LineCode } from "../../../shared/domain/charge-lines.js";
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";
import type { IsoDate } from "../../../shared/utils/types.js";

/** `cash`: everybody gets it. The others only if you trade in a car, or your employer qualifies. */
export const DISCOUNT_KINDS = ["cash", "exchange", "corporate"] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number];

export type QuotedLine = { code: LineCode; amountPaise: number };
export type QuotedDiscount = {
  kind: DiscountKind;
  amountPaise: number;
  /** The buyer gets it: always for `cash`; for the others once they say that they qualify. */
  applies: boolean;
};

/** What the buyer enters from the dealer's paper. */
export type QuoteInput = {
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  dealerName: string | null;
  showroomId: string | null;
  quotedOn: IsoDate;
  expiresOn: IsoDate | null;
  /** A charge that isn't here wasn't on the quote; one at ₹0 was. */
  lines: QuotedLine[];
  discounts: QuotedDiscount[];
};

export type MissingCharge = { code: string; label: string };
/** The audit as the buyer saw it, kept whole: fair price, the rules used, verdicts. */
export type AuditSnapshot = {
  asOf: IsoDate;
  lines: { code: string; label: string }[];
  missing: MissingCharge[];
} & Record<string, unknown>;

export type NewVersion = {
  input: QuoteInput;
  /** Tells a retry from another quote. */
  inputHash: string;
  payablePaise: number;
  audit: AuditSnapshot;
};

export type SavedVersion = QuoteInput & {
  version: number;
  payablePaise: number;
  complete: boolean;
  audit: AuditSnapshot;
  createdAt: string;
};

export type SavedQuoteSummary = {
  id: string;
  name: string;
  variantId: string;
  variantName: string;
  currentVersion: number;
  createdAt: string;
  updatedAt: string;
  /** Of the current version. */
  dealerName: string | null;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  quotedOn: IsoDate;
  expiresOn: IsoDate | null;
  payablePaise: number;
  complete: boolean;
};

export type SavedQuote = Pick<
  SavedQuoteSummary,
  "id" | "name" | "variantId" | "variantName" | "currentVersion" | "createdAt" | "updatedAt"
> & {
  versions: { version: number; createdAt: string; payablePaise: number }[];
  version: SavedVersion;
};

/** PORT: the line-by-line audit against today's fair price (met by quote-audit; container.ts). */
export interface QuoteAuditor {
  audit(
    quote: Pick<QuoteInput, "variantId" | "pincode" | "ownerType" | "paymentMode" | "lines">,
  ): Promise<AuditSnapshot>;
}
