import type { OfferSource } from "@/services/fairquote";

/** Where a showroom's quote came from, in a buyer's words. */
export const quoteSourceLabel: Record<OfferSource, string> = {
  dealer_quote: "Dealer’s written quote",
  mystery_shop: "Price given to our visitor",
  buyer_report: "Reported by a buyer",
};
