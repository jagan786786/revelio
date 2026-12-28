"use client";

import type { FairPriceInput } from "@/services/fairquote";
import { usePurchase } from "./use-purchase";
import { usePurchaseParams } from "./use-purchase-params";

/** The purchase in the address, and for what that leaves out the one the buyer is working on. */
export function useLinkedPurchase(): FairPriceInput {
  const current = usePurchase();
  const { fromAddress } = usePurchaseParams();
  return { ...current, ...fromAddress };
}
