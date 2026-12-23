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
  const params = new URLSearchParams({
    [PURCHASE_PARAMS.car]: variantId,
    [PURCHASE_PARAMS.pincode]: pincode,
    [PURCHASE_PARAMS.buyer]: ownerType,
    [PURCHASE_PARAMS.payment]: payment,
  });
  return `${route}?${params}`;
}
