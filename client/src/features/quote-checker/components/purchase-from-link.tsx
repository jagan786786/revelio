"use client";

import { useEffect, useRef } from "react";

import { usePurchaseParams } from "@/features/purchase";
import type { FairPriceInput } from "@/services/fairquote";

/**
 * Reports the purchase named in the address, once ("Audit a quote for this car"). It draws
 * nothing: reading the address needs a <Suspense>, and this keeps the page itself out of it.
 */
export function PurchaseFromLink({
  onFound,
}: {
  onFound: (purchase: Partial<FairPriceInput>) => void;
}) {
  const { fromAddress } = usePurchaseParams();
  const reported = useRef(false);
  useEffect(() => {
    if (reported.current || Object.keys(fromAddress).length === 0) return;
    reported.current = true;
    onFound(fromAddress);
  }, [fromAddress, onFound]);
  return null;
}
