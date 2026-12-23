"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useAccount } from "@/features/account";
import { useLatestCheck } from "@/providers/price-history";
import {
  defaultFairPriceInput,
  isLiveApi,
  variantsQuery,
  type FairPriceInput,
} from "@/services/fairquote";

/**
 * The purchase the buyer is working on: car, place, buyer and payment together. It is their
 * latest price check (from any device when live); before the first one, how they said they buy
 * in Settings, with a car from the catalogue. Every screen that isn't told otherwise uses it.
 */
export function usePurchase(): FairPriceInput {
  const latest = useLatestCheck();
  const { account } = useAccount();
  const buying = account?.preferences.buying;
  const { data: variants } = useQuery({ ...variantsQuery(), enabled: isLiveApi() });

  return useMemo(() => {
    if (latest) {
      const { variantId, pincode, ownerType, payment } = latest;
      return { variantId, pincode, ownerType, payment };
    }
    const usual = defaultFairPriceInput.variantId;
    const known = !variants?.[0] || variants.some((car) => car.id === usual);
    return {
      variantId: known ? usual : variants[0]!.id,
      pincode: buying?.pincode ?? defaultFairPriceInput.pincode,
      ownerType: buying?.ownerType ?? defaultFairPriceInput.ownerType,
      payment: buying?.payment ?? defaultFairPriceInput.payment,
    };
  }, [latest, buying, variants]);
}
