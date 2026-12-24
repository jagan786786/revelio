import { listVariants } from "../catalogue/catalogue.service";
import { showrooms } from "../demo/demo-data";
import { calculateFairPrice, defaultFairPriceInput, findVariant } from "../demo/demo-pricing";
import type { FairPriceInput } from "../pricing/pricing.types";
import { liveApi } from "../session";
import type { Showroom, ShowroomComparison } from "./showrooms.types";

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
    const variant = (await listVariants()).find((car) => car.id === purchase.variantId);
    if (!variant) throw new Error("We don’t price this car yet.");
    return liveApi.compareShowrooms({ ...purchase, radiusKm }, variant);
  }
  return {
    variant: findVariant(purchase.variantId),
    radiusKm,
    showrooms: demoShowrooms({ ...purchase, radiusKm }),
    sourceNote: "Showroom quotes · updated today",
  };
}
