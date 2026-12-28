"use client";

import { useQuery } from "@tanstack/react-query";

import { useKeepPurchase, useLinkedPurchase } from "@/features/purchase";
import {
  carPhotosQuery,
  carsOnSaleQuery,
  fairPriceQuery,
  NEARBY_KM,
  showroomComparisonQuery,
  type FairPriceInput,
} from "@/services/fairquote";
import { byModel } from "../lib/cars";
import { useBrandShowrooms } from "./use-brand-showrooms";

/** One car: its price, the other variants of the model, and who sells it near the buyer. */
export function useCarPage(variantId: string) {
  const { pincode, ownerType, payment } = useLinkedPurchase();
  const link = useKeepPurchase();
  const purchase: FairPriceInput = { variantId, pincode, ownerType, payment };
  const cars = useQuery(carsOnSaleQuery(purchase));
  const car = cars.data?.cars.find(({ variant }) => variant.id === variantId) ?? null;
  const known = car !== null;
  const fair = useQuery({ ...fairPriceQuery(purchase), enabled: known });
  const sellers = useQuery({
    ...showroomComparisonQuery({ ...purchase, radiusKm: NEARBY_KM }),
    enabled: known,
  });
  const photos = useQuery({ ...carPhotosQuery(variantId), enabled: known });
  const nearBrand = useBrandShowrooms(pincode);

  return {
    link,
    /** Until all of them are here, the one from the list, so that the page doesn't jump. */
    photos: photos.data ?? (car?.photo ? [car.photo] : []),
    purchase,
    /** Undefined while loading, null when we have no price for this car here. */
    car: cars.data ? car : undefined,
    error: cars.data ? null : cars.error,
    retry: () => void cars.refetch(),
    placeName: cars.data?.locality ?? "",
    variants: byModel(cars.data?.cars ?? []).find((model) => model.cars.includes(car!))?.cars ?? [],
    /** What the price is made of; the add-ons a buyer can refuse are not in it. */
    lines: (fair.data?.lines ?? []).filter(({ bucket }) => bucket !== "optional"),
    showrooms: sellers.data?.showrooms ?? [],
    sellers: sellers.isError
      ? ("failed" as const)
      : sellers.data
        ? ("ready" as const)
        : ("loading" as const),
    retrySellers: () => void sellers.refetch(),
    near: car ? nearBrand(car.variant.brand) : undefined,
  };
}
export type CarPageState = ReturnType<typeof useCarPage>;
