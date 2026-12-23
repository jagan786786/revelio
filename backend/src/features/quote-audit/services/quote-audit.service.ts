/**
 * SERVICE: audit a dealer's quote. Gets the fair price through the FairPriceSource port,
 * then runs the pure engine. Stateless and read-only, so concurrent requests can't affect
 * each other. Costs what a fair price costs: the car, its price, the tax rules and the insurance
 * range are read every time, and only the pincode is remembered.
 */
import { auditQuote } from "../engine/audit-engine.js";
import type {
  FairPriceForAudit,
  FairPriceSource,
  QuoteAudit,
  QuoteToAudit,
} from "../models/quote-audit.model.js";

export class QuoteAuditService<Fair extends FairPriceForAudit = FairPriceForAudit> {
  constructor(
    private readonly fairPrices: FairPriceSource<Fair>,
    /** How the fair-price feature shows a price (container.ts passes its own mapper). */
    private readonly toJson: (fair: Fair) => object,
  ) {}

  /** The audit and the very fair price it was made against, so a screen never mixes two. */
  async audit(quote: QuoteToAudit): Promise<{ audit: QuoteAudit; fairPrice: object }> {
    const { lines, ...purchase } = quote;
    const fair = await this.fairPrices.calculate(purchase);
    return { audit: auditQuote(lines, fair), fairPrice: this.toJson(fair) };
  }
}
