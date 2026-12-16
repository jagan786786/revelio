/**
 * SERVICE: audit a dealer's quote. Gets the fair price through the FairPriceSource port,
 * then runs the pure engine. Stateless and read-only, so concurrent requests can't affect
 * each other; with the cached fair-price repository behind the port, an audit usually costs
 * one database query.
 */
import { auditQuote } from "../engine/audit-engine.js";
import type { FairPriceSource, QuoteAudit, QuoteToAudit } from "../models/quote-audit.model.js";

export class QuoteAuditService {
  constructor(private readonly fairPrices: FairPriceSource) {}

  async audit(quote: QuoteToAudit): Promise<QuoteAudit> {
    const { lines, ...purchase } = quote;
    const fair = await this.fairPrices.calculate(purchase);
    return auditQuote(lines, fair);
  }
}
