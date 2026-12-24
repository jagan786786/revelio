import { toRupees } from "../http/money";
import { toFairPrice } from "../pricing/pricing.mapper";
import type { PriceLine } from "../pricing/pricing.types";
import type { ApiQuoteAudit } from "./quote-audit.api";
import type { QuoteCheck } from "./quote-audit.types";

const AUDIT_CODES = new Set([
  "ex_showroom",
  "road_tax",
  "road_safety_cess",
  "registration",
  "hsrp",
  "smart_card",
  "tcs",
  "hypothecation",
  "insurance",
  "accessories",
  "handling",
  "extended_warranty",
]);

/** App line id ("road-tax" or "road_tax") → the API's line code, or null if it has none. */
export function toAuditCode(lineId: string): string | null {
  const code = lineId.replace(/-/g, "_");
  return AUDIT_CODES.has(code) ? code : null;
}

export function toAuditedQuote(body: ApiQuoteAudit, quote: QuoteCheck): QuoteCheck {
  const fair = toFairPrice(body.fairPrice, quote.fair.pincode);
  const quoted = new Map(quote.lines.map((line) => [toAuditCode(line.id), line]));
  const overcharge = new Map(body.lines.map((line) => [line.code, toRupees(line.overchargePaise)]));
  const auditedLine = (line: PriceLine): PriceLine => {
    const code = toAuditCode(line.id);
    return {
      ...line,
      // Nothing quoted for a charge that is new since the page loaded.
      dealerAmount: quoted.get(code)?.dealerAmount ?? 0,
      overcharge: (code && overcharge.get(code)) || 0,
    };
  };
  const known = new Set(fair.lines.map((line) => toAuditCode(line.id)));
  return {
    fair,
    lines: [
      ...fair.lines.map(auditedLine),
      // Quoted, but no longer a charge on this purchase: nothing is due.
      ...quote.lines
        .filter((line) => line.dealerAmount > 0 && !known.has(toAuditCode(line.id)))
        .map((line) => auditedLine({ ...line, fairAmount: 0 })),
    ],
  };
}
