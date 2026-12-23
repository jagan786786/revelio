"use client";

import { useQuery } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import { useState } from "react";

import { useAdminMutation, usePagedList } from "@/features/admin-shell";
import {
  adminKeys,
  adminPricesQuery,
  adminTools,
  isLiveApi,
  variantsQuery,
} from "@/services/fairquote";

type Acting = { id: number; action: "correct" | "withdraw" };

/** The price list (its car filter lives in the URL) and which row is being fixed. */
export function usePriceHistory() {
  const live = isLiveApi();
  const [carId, setCarId] = useQueryState("car");
  const [acting, setActing] = useState<Acting | null>(null);
  const cars = useQuery({ ...variantsQuery(), enabled: live });
  const list = usePagedList({ ...adminPricesQuery(carId), enabled: live });

  const withdraw = useAdminMutation(
    ({ id, reason }: { id: number; reason: string }) => adminTools().withdrawPrice(id, reason),
    {
      success: ({ reopenedId }) =>
        reopenedId === null
          ? "Price withdrawn. This car has no price for those dates now."
          : "Price withdrawn. The one before it applies again.",
      changes: [adminKeys.prices, adminKeys.cars],
      onSuccess: () => setActing(null),
    },
  );

  return {
    list,
    cars: cars.data ?? [],
    carId,
    setCarId: (id: string | null) => void setCarId(id),
    acting,
    act: (id: number, action: Acting["action"]) => setActing({ id, action }),
    stop: () => setActing(null),
    withdraw: withdraw.mutate,
    withdrawing: withdraw.isPending,
  };
}
