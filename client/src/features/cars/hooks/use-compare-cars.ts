"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { parseAsArrayOf, parseAsString, useQueryState } from "nuqs";
import { startTransition } from "react";
import { toast } from "sonner";

import { useKeepPurchase, useLinkedPurchase } from "@/features/purchase";
import { withPurchase } from "@/lib/purchase-link";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import {
  carsOnSaleQuery,
  loanQuery,
  NEARBY_KM,
  showroomComparisonQuery,
  type CarOnSale,
} from "@/services/fairquote";
import { compareHref, priceOf } from "../lib/cars";
import { LOAN, MOST_CARS, type Compared } from "../lib/compare";
import { useBrandShowrooms } from "./use-brand-showrooms";

const loanFor = (car: CarOnSale) => {
  const price = priceOf(car);
  const downPayment = Math.round((price * LOAN.downPercent) / 100);
  const { annualRatePercent, months } = LOAN;
  return { price, downPayment, annualRatePercent, months };
};

/** Up to three cars of any brand, side by side. Which ones is in the address, so it can be shared. */
export function useCompareCars() {
  const { pincode, ownerType, payment } = useLinkedPurchase();
  const link = useKeepPurchase();
  const purchase = { pincode, ownerType, payment };
  const { data, error, refetch } = useQuery(carsOnSaleQuery(purchase));
  const nearBrand = useBrandShowrooms(pincode);
  const { copy } = useCopyToClipboard();
  const [asked, setAsked] = useQueryState(
    "cars",
    parseAsArrayOf(parseAsString)
      .withDefault([])
      .withOptions({ history: "replace", scroll: false, startTransition }),
  );
  const all = data?.cars ?? [];
  const cars = [...new Set(asked)]
    .flatMap((id) => all.find(({ variant }) => variant.id === id) ?? [])
    .slice(0, MOST_CARS);
  const ids = cars.map(({ variant }) => variant.id);

  const loans = useQueries({ queries: cars.map((car) => loanQuery(loanFor(car))) });
  const quotes = useQueries({
    queries: ids.map((variantId) =>
      showroomComparisonQuery({ ...purchase, variantId, radiusKm: NEARBY_KM }),
    ),
  });
  const compared = cars.map((car, index): Compared => ({
    car,
    monthly: loans[index]?.data?.monthly ?? null,
    nearestKm: nearBrand(car.variant.brand)?.nearestKm ?? null,
    lowestQuote: quotes[index]?.data?.priceRange?.lowest ?? null,
  }));

  const share = async (title: string) => {
    // With the place, the buyer and the payment: whoever opens it sees the same prices.
    const url = `${window.location.origin}${withPurchase(compareHref(ids), purchase)}`;
    if (typeof navigator.share !== "function") {
      await copy(url, "Link copied");
      return;
    }
    try {
      await navigator.share({ title, url });
    } catch (problem) {
      const closed = problem instanceof DOMException && problem.name === "AbortError";
      if (!closed) toast.error("That didn’t work. Copy the address of this page instead.");
    }
  };

  return {
    link,
    loading: !data && !error,
    error: data ? null : error,
    retry: () => void refetch(),
    placeName: data?.locality ?? "",
    all,
    compared,
    canAdd: cars.length < MOST_CARS,
    add: (id: string) => void setAsked([...ids, id]),
    change: (from: string, to: string) => void setAsked(ids.map((id) => (id === from ? to : id))),
    remove: (gone: string) => void setAsked(ids.filter((id) => id !== gone)),
    share: (title: string) => void share(title),
  };
}
export type CompareCarsState = ReturnType<typeof useCompareCars>;
