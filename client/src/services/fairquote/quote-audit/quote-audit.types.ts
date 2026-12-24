import type { FairPrice, PriceLine } from "../pricing/pricing.types";

export type QuoteCheck = {
  lines: PriceLine[];
  fair: FairPrice;
};

export type QuoteSummary = {
  dealerTotal: number;
  /** Sum of every amount above the fair figure, line by line. */
  overcharge: number;
  flaggedLines: PriceLine[];
};
