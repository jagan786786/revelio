"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  adminKeys,
  adminShowroomsQuery,
  createCar,
  createShowroom,
  fairquoteKeys,
  forgetCachedVariants,
  isLiveApi,
  updateShowroom,
  type AdminShowroom,
} from "@/services/fairquote";
import { matches } from "../lib/search";
import {
  blankShowroom,
  carSchema,
  showroomSchema,
  toShowroomInput,
  toShowroomValues,
  type CarValues,
  type ShowroomValues,
} from "../lib/schema";

/** Which showroom the form is editing: none (closed), a new one, or an existing id. */
type Editing =
  | { mode: "closed" }
  | { mode: "new" }
  /** `version`: the one the edit started from, so it can't overwrite someone else's. */
  | { mode: "edit"; id: string; version: number };

/** State and handlers for the admin catalogue screen (showrooms and cars). */
export function useCatalogue() {
  const live = isLiveApi();
  const queryClient = useQueryClient();
  const showrooms = useQuery({ ...adminShowroomsQuery(), enabled: live });
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Editing>({ mode: "closed" });

  const showroomForm = useForm<ShowroomValues>({
    resolver: zodResolver(showroomSchema),
    defaultValues: blankShowroom,
  });
  const carForm = useForm<CarValues>({
    resolver: zodResolver(carSchema),
    defaultValues: {
      id: "",
      brand: "",
      model: "",
      name: "",
      fuel: "petrol",
      transmission: "manual",
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: adminKeys.all });

  const saveShowroom = useMutation({
    mutationFn: (values: ShowroomValues) => {
      const { id: _id, ...fields } = toShowroomInput(values);
      return editing.mode === "edit"
        ? updateShowroom(editing.id, fields, editing.version)
        : createShowroom(toShowroomInput(values));
    },
    onSuccess: (saved: AdminShowroom) => {
      toast.success(
        editing.mode === "edit" ? `Saved ${saved.name}` : `Added ${saved.name} (${saved.id})`,
      );
      setEditing({ mode: "closed" });
      void refresh();
    },
    onError: (error) => toast.error(error.message),
  });

  /** Opening or closing a showroom: the same PUT with isActive flipped. */
  const setActive = useMutation({
    mutationFn: (showroom: AdminShowroom) => {
      const { id: _id, ...fields } = toShowroomInput({
        ...toShowroomValues(showroom),
        isActive: !showroom.isActive,
      });
      return updateShowroom(showroom.id, fields, showroom.version);
    },
    onSuccess: (saved) => {
      toast.success(
        saved.isActive ? `${saved.name} is listed again` : `${saved.name} is hidden from buyers`,
      );
      void refresh();
    },
    onError: (error) => toast.error(error.message),
  });

  const addCar = useMutation({
    mutationFn: (values: CarValues) => createCar({ ...values, id: values.id.trim() || null }),
    onSuccess: (car) => {
      toast.success(
        `Added ${car.brand} ${car.model} ${car.name} (${car.id}). Publish its ex-showroom price next.`,
      );
      carForm.reset();
      forgetCachedVariants();
      void refresh();
      void queryClient.invalidateQueries({ queryKey: fairquoteKeys.variants() });
    },
    onError: (error) => toast.error(error.message),
  });

  const all = showrooms.data ?? [];
  return {
    showrooms: all.filter((s) => matches(search, s.name, s.area, s.pincode, s.brand, s.id)),
    total: all.length,
    search,
    setSearch,
    loading: live && showrooms.isPending,
    failed: showrooms.isError,
    editing,
    startNew: () => {
      showroomForm.reset(blankShowroom);
      setEditing({ mode: "new" });
    },
    startEdit: (showroom: AdminShowroom) => {
      showroomForm.reset(toShowroomValues(showroom));
      setEditing({ mode: "edit", id: showroom.id, version: showroom.version });
    },
    cancelEdit: () => setEditing({ mode: "closed" }),
    showroomForm,
    savingShowroom: saveShowroom.isPending,
    onSaveShowroom: showroomForm.handleSubmit((values) => saveShowroom.mutate(values)),
    toggleActive: (showroom: AdminShowroom) => setActive.mutate(showroom),
    carForm,
    addingCar: addCar.isPending,
    onAddCar: carForm.handleSubmit((values) => addCar.mutate(values)),
  };
}

export type CatalogueState = ReturnType<typeof useCatalogue>;
