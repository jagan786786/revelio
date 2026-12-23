"use client";

import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { startTransition } from "react";

import { OWNER_TYPES, PINCODE_PATTERN, type FairPriceInput } from "@/services/fairquote";

/** The purchase in the address (see lib/purchase-link). Anything malformed counts as left out. */
export function usePurchaseParams() {
  const [params, setParams] = useQueryStates(
    {
      car: parseAsString,
      pincode: parseAsString,
      buyer: parseAsStringLiteral(OWNER_TYPES),
      payment: parseAsStringLiteral(["cash", "loan"] as const),
    },
    { history: "replace", scroll: false, startTransition },
  );
  const { car, pincode, buyer, payment } = params;
  const fromAddress: Partial<FairPriceInput> = {
    ...(car && { variantId: car }),
    ...(pincode && PINCODE_PATTERN.test(pincode) && { pincode }),
    ...(buyer && { ownerType: buyer }),
    ...(payment && { payment }),
  };
  const setPurchase = (change: Partial<FairPriceInput>) =>
    void setParams({
      ...(change.variantId && { car: change.variantId }),
      ...(change.pincode && { pincode: change.pincode }),
      ...(change.ownerType && { buyer: change.ownerType }),
      ...(change.payment && { payment: change.payment }),
    });
  return { fromAddress, setPurchase };
}
