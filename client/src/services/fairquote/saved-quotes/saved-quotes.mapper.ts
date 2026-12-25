import { toPaise, toRupees } from "../http/money";
import { toAuditedQuote, toAuditCode } from "../quote-audit/quote-audit.mapper";
import type { ApiQuoteAudit } from "../quote-audit/quote-audit.api";
import type { QuoteCheck } from "../quote-audit/quote-audit.types";
import type { FairPriceInput } from "../pricing/pricing.types";
import type {
  DiscountKind,
  QuoteDetails,
  SavedQuote,
  SavedQuoteSummary,
} from "./saved-quotes.types";

type ApiInput = {
  variantId: string;
  pincode: string;
  ownerType: FairPriceInput["ownerType"];
  paymentMode: FairPriceInput["payment"];
  dealerName: string | null;
  quotedOn: string;
  expiresOn: string | null;
};
export type ApiSavedQuoteSummary = ApiInput & {
  id: string;
  name: string;
  variantName: string;
  currentVersion: number;
  payablePaise: number;
  complete: boolean;
};
export type ApiSavedQuote = {
  id: string;
  name: string;
  variantName: string;
  currentVersion: number;
  versions: { version: number; createdAt: string; payablePaise: number }[];
  version: ApiInput & {
    version: number;
    createdAt: string;
    lines: { code: string; amountPaise: number }[];
    discounts: { kind: DiscountKind; amountPaise: number; applies: boolean }[];
    payablePaise: number;
    audit: Omit<ApiQuoteAudit, "lines"> & {
      lines: { code: string; label: string; overchargePaise: number }[];
      missing: { code: string; label: string }[];
    };
  };
};

export const toSavedQuoteSummary = (api: ApiSavedQuoteSummary): SavedQuoteSummary => ({
  id: api.id,
  name: api.name,
  variantId: api.variantId,
  variantName: api.variantName,
  pincode: api.pincode,
  ownerType: api.ownerType,
  payment: api.paymentMode,
  dealerName: api.dealerName,
  quotedOn: api.quotedOn,
  expiresOn: api.expiresOn,
  currentVersion: api.currentVersion,
  payable: toRupees(api.payablePaise),
  complete: api.complete,
});

export function toSavedQuote(api: ApiSavedQuote): SavedQuote {
  const { version } = api;
  const check = toAuditedQuote(version.audit, {
    fair: { pincode: version.pincode },
    lines: version.lines.map(({ code, amountPaise }) => ({
      id: code,
      label: version.audit.lines.find((line) => line.code === code)?.label,
      dealerAmount: toRupees(amountPaise),
    })),
  });
  // The audit names some lines its own way ("extended-warranty"): here by the id they have on it.
  const idOf = new Map(check.lines.map((line) => [toAuditCode(line.id), line.id]));
  return {
    id: api.id,
    name: api.name,
    variantName: api.variantName,
    currentVersion: api.currentVersion,
    versions: api.versions.map((one) => ({
      version: one.version,
      createdAt: one.createdAt,
      payable: toRupees(one.payablePaise),
    })),
    version: version.version,
    savedAt: version.createdAt,
    check,
    details: {
      name: api.name,
      dealerName: version.dealerName,
      quotedOn: version.quotedOn,
      expiresOn: version.expiresOn,
      discounts: version.discounts.map(({ kind, amountPaise, applies }) => ({
        kind,
        amount: toRupees(amountPaise),
        applies,
      })),
      listedLines: version.lines.map(({ code }) => idOf.get(code) ?? code),
    },
    payable: toRupees(version.payablePaise),
    missing: version.audit.missing.map((charge) => charge.label),
  };
}

/** The request body for saving an audited quote. */
export function toQuoteBody({ fair, lines }: QuoteCheck, details: QuoteDetails) {
  const listed = new Set(details.listedLines.map(toAuditCode));
  return {
    name: details.name,
    dealerName: details.dealerName,
    quotedOn: details.quotedOn,
    expiresOn: details.expiresOn,
    variantId: fair.variantId,
    pincode: fair.pincode,
    ownerType: fair.ownerType,
    paymentMode: fair.payment,
    lines: lines.flatMap((line) => {
      const code = toAuditCode(line.id);
      return code && listed.has(code) ? [{ code, amountPaise: toPaise(line.dealerAmount) }] : [];
    }),
    discounts: details.discounts.map(({ kind, amount, applies }) => ({
      kind,
      amountPaise: toPaise(amount),
      applies,
    })),
  };
}
