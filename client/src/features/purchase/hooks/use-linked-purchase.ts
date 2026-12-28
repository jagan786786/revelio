"use client";

import { withPurchase } from "@/lib/purchase-link";
import type { FairPriceInput } from "@/services/fairquote";
import { usePurchase } from "./use-purchase";
import { usePurchaseParams } from "./use-purchase-params";

/** The purchase in the address, and for what that leaves out the one the buyer is working on. */
export function useLinkedPurchase(): FairPriceInput {
  const current = usePurchase();
  const { fromAddress } = usePurchaseParams();
  return { ...current, ...fromAddress };
}

/**
 * For the links on a page opened with a purchase in its address: the next page is then about the same
 * place, buyer and payment. Without one, links stay as they are.
 */
export function useKeepPurchase(): (href: string) => string {
  const { fromAddress } = usePurchaseParams();
  return (href) => withPurchase(href, fromAddress);
}
export type KeepPurchase = ReturnType<typeof useKeepPurchase>;
