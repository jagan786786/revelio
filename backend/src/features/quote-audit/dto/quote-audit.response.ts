/**
 * DTO (out): the audit as JSON. Money in integer paise, in fields ending in `Paise`.
 */
import type { QuoteAudit } from "../models/quote-audit.model.js";

export function toQuoteAuditJson(audit: QuoteAudit) {
  return {
    variantId: audit.variantId,
    asOf: audit.asOf,
    currency: "INR",
    lines: audit.lines.map((line) => ({
      code: line.code,
      kind: line.kind,
      label: line.label,
      dealerAmountPaise: line.dealerAmount,
      fairAmountPaise: line.fairAmount,
      fairHighPaise: line.fairHigh,
      overchargePaise: line.overcharge,
      verdict: line.verdict,
      basis: line.basis,
    })),
    totals: {
      dealerPaise: audit.dealerTotal,
      fairPaise: audit.fairTotal,
      overchargePaise: audit.overcharge,
    },
    missing: audit.missing,
  };
}
