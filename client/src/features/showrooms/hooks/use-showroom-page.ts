"use client";

import { useQuery } from "@tanstack/react-query";

import { useKeepPurchase, useLinkedPurchase } from "@/features/purchase";
import {
  carsOnSaleQuery,
  FairQuoteApiError,
  showroomPricesQuery,
  type CarOnSale,
  type ShowroomPrice,
} from "@/services/fairquote";

/** One showroom, and what it charges the buyer for each car. */
export function useShowroomPage(showroomId: string) {
  const { pincode, ownerType, payment } = useLinkedPurchase();
  const link = useKeepPurchase();
  const purchase = { pincode, ownerType, payment };
  const { data, error, refetch } = useQuery({
    ...showroomPricesQuery(showroomId, purchase),
    retry: (failures, problem) => failures < 3 && !isUnknown(problem),
  });
  const cars = useQuery(carsOnSaleQuery(purchase));

  const offers = (data?.prices ?? []).flatMap(
    (price): { price: ShowroomPrice; car: CarOnSale }[] => {
      const car = cars.data?.cars.find(({ variant }) => variant.id === price.variantId);
      return car ? [{ price, car }] : [];
    },
  );
  return {
    link,
    purchase,
    loading: !error && (!data || (cars.isPending && !cars.isError)),
    /** There is no such showroom, or it is closed. */
    unknown: !data && isUnknown(error),
    error: data ? cars.error : error,
    retry: () => {
      void refetch();
      if (cars.isError) void cars.refetch();
    },
    placeName: cars.data?.locality ?? "",
    showroom: data?.showroom,
    distanceKm: data?.distanceKm ?? null,
    offers,
  };
}
export type ShowroomPageState = ReturnType<typeof useShowroomPage>;

const isUnknown = (error: unknown) => error instanceof FairQuoteApiError && error.status === 404;
