import { listVariants } from "../catalogue/catalogue.service";
import { showrooms } from "../demo/demo-data";
import { calculateFairPrice, defaultFairPriceInput, findVariant } from "../demo/demo-pricing";
import { FairQuoteApiError } from "../http/request";
import type { FairPriceInput } from "../pricing/pricing.types";
import { liveApi } from "../session";
import { priceRangeOf } from "./showroom-prices";
import type { OfferStatus, Showroom, ShowroomComparison } from "./showrooms.types";

/** Demo: the sample showrooms within `radiusKm`, priced for this purchase, lowest price first. */
function demoShowrooms({ radiusKm, ...purchase }: FairPriceInput & { radiusKm: number }) {
  // Each sample showroom keeps its markup over the Thar's fair price and applies it to the
  // chosen car, scaled to the car's price, so no showroom ever lands below the fair price.
  const baseVariant = defaultFairPriceInput.variantId;
  const baseFair = calculateFairPrice({ variantId: baseVariant }).fairLow;
  const fair = calculateFairPrice(purchase).fairLow;
  const scale = findVariant(purchase.variantId).exShowroom / findVariant(baseVariant).exShowroom;
  return showrooms
    .filter((showroom) => showroom.distanceKm <= radiusKm)
    .map((showroom) => ({
      ...showroom,
      price: fair + Math.round(Math.max(showroom.price - baseFair, 0) * scale),
    }))
    .sort((left, right) => left.price - right.price)
    .map((showroom, index): Showroom => ({
      ...showroom,
      valuePrice: showroom.price,
      complete: true,
      badges: index === 0 ? ["lowest_price"] : [],
    }));
}

/** Showrooms near a pincode for one purchase, lowest price first (incomplete quotes last). */
export async function getShowroomComparison({
  radiusKm = 20,
  ...rest
}: Partial<FairPriceInput> & { radiusKm?: number } = {}): Promise<ShowroomComparison> {
  const purchase = { ...defaultFairPriceInput, ...rest };
  if (liveApi) {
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
  const showrooms = demoShowrooms({ ...purchase, radiusKm });
  return {
    variant: findVariant(purchase.variantId),
    radiusKm,
    showrooms,
    total: showrooms.length,
    priceRange: priceRangeOf(showrooms),
    sourceNote: "Showroom quotes · updated today",
  };
}

/** What became of the quote an alert was about. Null: we don't know this quote. */
export async function getOfferStatus(offerId: number): Promise<OfferStatus | null> {
  if (!liveApi) return null;
  try {
    return await liveApi.getOfferStatus(offerId);
  } catch (error) {
    if (error instanceof FairQuoteApiError && error.status === 404) return null;
    throw error;
  }
}
