/**
 * MODEL: a dealer's quote, line by line, and the audit of it. Plain data, no I/O.
 * Money is integer paise.
 */
import type { LineCode } from "../../../shared/domain/charge-lines.js";
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";
import type { Paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";

export {
  ADD_ON_LINE_CODES,
  FIXED_LINE_CODES,
  LINE_CODES,
  type LineCode,
} from "../../../shared/domain/charge-lines.js";
export type LineKind = "fixed" | "range" | "add_on";

/** Amounts within this of fair are rounding, not overcharging (₹500). */
export const OVERCHARGE_TOLERANCE: Paise = 500_00 as Paise;

export type QuoteLine = { code: LineCode; amount: Paise };

export type QuoteToAudit = {
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  asOf?: IsoDate | undefined;
  lines: QuoteLine[];
};

export type LineVerdict = "fair" | "overcharged" | "refusable";

export type AuditedLine = {
  code: LineCode;
  kind: LineKind;
  label: string;
  dealerAmount: Paise;
  /** What this line should cost. For a range, the low end. */
  fairAmount: Paise;
  /** For a range only: the high end of the fair range. */
  fairHigh: Paise | null;
  /** Dealer amount above fair (above the high end, for a range), beyond the tolerance; or 0. */
  overcharge: Paise;
  verdict: LineVerdict;
  /** Why the fair amount is what it is. */
  basis: string;
};

export type QuoteAudit = {
  variantId: string;
  asOf: IsoDate;
  lines: AuditedLine[];
  dealerTotal: Paise;
  fairTotal: Paise;
  overcharge: Paise;
  /** Charges the buyer will have to pay that the quote doesn't list. */
  missing: { code: string; label: string }[];
};

/**
 * PORT: what the audit needs from fair-price, and nothing more. The fair-price feature's
 * service satisfies it (container.ts wires them), so this feature never imports another.
 */
export type FairPriceForAudit = {
  variant: { id: string };
  asOf: IsoDate;
  fixedLines: { component: string; label: string; amount: Paise; basis: string }[];
  insurance: { low: Paise; high: Paise; source: string };
};

export interface FairPriceSource<Fair extends FairPriceForAudit = FairPriceForAudit> {
  calculate(request: Omit<QuoteToAudit, "lines">): Promise<Fair>;
}
