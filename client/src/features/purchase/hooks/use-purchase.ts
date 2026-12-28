"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useAccount } from "@/features/account";
import { usePlace } from "@/features/place";
import { useLatestCheck } from "@/providers/price-history";
import { variantsQuery, type FairPriceInput } from "@/services/fairquote";

/**
 * The purchase the buyer is working on: car, place, buyer and payment together. The place is the one
 * they chose; the rest is their latest price check, from any device, and before the first one how
 * they said they buy in Settings, with the first car we price. Every screen that isn't told otherwise
 * uses it. The car or the pincode is empty while there is none.
 */
export function usePurchase(): FairPriceInput {
  const latest = useLatestCheck();
  const { account } = useAccount();
  const buying = account?.preferences.buying;
  const { pincode } = usePlace();
  const { data: variants } = useQuery(variantsQuery());

  return useMemo(
    () => ({
      variantId: latest?.variantId ?? variants?.[0]?.id ?? "",
      pincode: pincode ?? latest?.pincode ?? "",
      ownerType: latest?.ownerType ?? buying?.ownerType ?? "individual",
      payment: latest?.payment ?? buying?.payment ?? "cash",
    }),
    [latest, buying, variants, pincode],
  );
}

/** Whether there is enough to ask for a price: a car and a place. */
export const canBePriced = ({ variantId, pincode }: FairPriceInput) =>
  variantId !== "" && pincode !== "";
