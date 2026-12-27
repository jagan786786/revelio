import { listVariants } from "../catalogue/catalogue.service";
import { FairQuoteApiError } from "../http/request";
import type { FairPriceInput } from "../pricing/pricing.types";
import { liveApi } from "../session";
import type { OfferStatus, ShowroomComparison } from "./showrooms.types";

/** Showrooms near a pincode for one purchase, lowest price first (incomplete quotes last). */
export async function getShowroomComparison({
  radiusKm = 20,
  ...purchase
}: FairPriceInput & { radiusKm?: number }): Promise<ShowroomComparison> {
  // Both at once: the showrooms don't need to wait for the list of cars.
  const [variants, compared] = await Promise.all([
    listVariants(),
    liveApi.compareShowrooms({ ...purchase, radiusKm }),
  ]);
  const variant = variants.find((car) => car.id === purchase.variantId);
  if (!variant) {
    throw new FairQuoteApiError("We don’t price this car yet.", 404, "variant_not_found");
  }
  return { ...compared, variant };
}

/** What became of the quote an alert was about. Null: we don't know this quote. */
export async function getOfferStatus(offerId: number): Promise<OfferStatus | null> {
  try {
    return await liveApi.getOfferStatus(offerId);
  } catch (error) {
    if (error instanceof FairQuoteApiError && error.status === 404) return null;
    throw error;
  }
}
