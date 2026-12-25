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

const NOT_DUE = {
  label: "Another charge",
  bucket: "fixed",
  source: "Not a charge on this purchase",
  explanation: "Nothing is due for this on your purchase, so ask what it is for.",
} as const satisfies Partial<PriceLine>;

/** The dealer's side of a quote: at least which charge, and how much (rupees). */
export type QuotedLines = {
  fair: Pick<QuoteCheck["fair"], "pincode">;
  lines: (Pick<PriceLine, "id" | "dealerAmount"> & Partial<PriceLine>)[];
};

/** The dealer's amounts next to an audit of them, whenever that was made. */
export function toAuditedQuote(body: ApiQuoteAudit, quote: QuotedLines): QuoteCheck {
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
        .map((line) => auditedLine({ ...NOT_DUE, ...line, fairAmount: 0 })),
    ],
  };
}
