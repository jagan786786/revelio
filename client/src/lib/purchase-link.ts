import type { FairPriceInput } from "@/services/fairquote";

/** The search parameters a purchase travels in (read by hooks/use-purchase-params). */
export const PURCHASE_PARAMS = {
  car: "car",
  pincode: "pincode",
  buyer: "buyer",
  payment: "payment",
};

/**
 * A link that carries the whole purchase, so the next page answers for the same car, buyer,
 * place and payment: /compare?car=…&pincode=…&buyer=individual_additional&payment=loan
 */
export function purchaseHref(
  route: string,
  { variantId, pincode, ownerType, payment }: FairPriceInput,
): string {
  const params = new URLSearchParams({ [PURCHASE_PARAMS.car]: variantId });
  return withPurchase(`${route}?${params}`, { pincode, ownerType, payment });
}

/**
 * A link to a page that names its cars itself (/cars/…, /compare-cars?cars=…), with where, by whom and
 * how it is bought. What is left out isn't in the link, and the next page uses the buyer's own.
 */
export function withPurchase(
  href: string,
  { pincode, ownerType, payment }: Partial<FairPriceInput>,
): string {
  const params = new URLSearchParams({
    ...(pincode && { [PURCHASE_PARAMS.pincode]: pincode }),
    ...(ownerType && { [PURCHASE_PARAMS.buyer]: ownerType }),
    ...(payment && { [PURCHASE_PARAMS.payment]: payment }),
  }).toString();
  return params === "" ? href : `${href}${href.includes("?") ? "&" : "?"}${params}`;
}
