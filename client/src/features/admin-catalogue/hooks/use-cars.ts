"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { useAdminMutation } from "@/features/admin-shell";
import {
  adminCarsQuery,
  adminKeys,
  adminTools,
  fairquoteKeys,
  forgetCachedVariants,
  type AdminCar,
  type CarChanges,
} from "@/services/fairquote";
import { toDetails, toDetailValues } from "../lib/car-details";
import { matches } from "../lib/search";
import { carChangesSchema, type CarChangesValues } from "../lib/schema";

/** Every car, with search, hiding, and editing one. */
export function useCars() {
  const cars = useQuery({ ...adminCarsQuery() });
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const update = useAdminMutation((car: CarChanges) => adminTools().updateCar(car), {
    success: (car) => `Saved ${car.name}${car.isActive ? "" : ". Buyers don’t see it now."}`,
    changes: [adminKeys.cars, fairquoteKeys.variants(), fairquoteKeys.carsOnSale()],
    onSuccess: () => {
      forgetCachedVariants();
      setEditingId(null);
    },
  });

  const all = cars.data ?? [];
  return {
    cars: all.filter((car) => matches(search, car.brand, car.model, car.name, car.id)),
    total: all.length,
    loading: cars.isPending,
    failed: cars.isError,
    search,
    setSearch,
    editingId,
    edit: setEditingId,
    saving: update.isPending,
    save: update.mutate,
    toggle: ({ id, name, fuel, transmission, isActive }: AdminCar) =>
      update.mutate({ id, name, fuel, transmission, isActive: !isActive }),
  };
}

/** The form for one car: its name, fuel and gearbox, and what buyers compare. */
export function useEditCarForm(car: AdminCar, save: (changes: CarChanges) => void) {
  const form = useForm<CarChangesValues>({
    resolver: zodResolver(carChangesSchema),
    defaultValues: {
      ...{ name: car.name, fuel: car.fuel, transmission: car.transmission },
      ...toDetailValues(car.details),
    },
  });
  return {
    form,
    onSubmit: form.handleSubmit(({ name, fuel, transmission, ...values }) => {
      const details = toDetails(values);
      const { id, isActive } = car;
      save({ id, isActive, name, fuel, transmission, ...(details && { details }) });
    }),
  };
}
