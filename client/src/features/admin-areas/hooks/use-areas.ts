"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { useAdminMutation } from "@/features/admin-shell";
import { adminKeys, adminTools, areasQuery, type Pincode, type Rto } from "@/services/fairquote";
import {
  blankPincode,
  blankRto,
  pincodeSchema,
  rtoSchema,
  type PincodeValues,
  type RtoValues,
} from "../lib/schema";

/** The areas we cover, adding and fixing a pincode, and adding an RTO. */
export function useAreas() {
  const areas = useQuery(areasQuery());
  const [rto, setRto] = useQueryState("rto");
  const [editing, setEditing] = useState<string | null>(null);
  const [editingRto, setEditingRto] = useState<string | null>(null);
  const pincodeForm = useForm<PincodeValues>({
    resolver: zodResolver(pincodeSchema),
    defaultValues: blankPincode,
  });
  const rtoForm = useForm<RtoValues>({
    resolver: zodResolver(rtoSchema),
    defaultValues: blankRto,
  });

  const stopEditing = () => {
    setEditing(null);
    pincodeForm.reset(blankPincode);
  };
  const savePincode = useAdminMutation(
    (pincode: Pincode) =>
      editing ? adminTools().updatePincode(pincode) : adminTools().addPincode(pincode),
    {
      success: ({ pincode, locality }) =>
        editing
          ? `Saved ${pincode}. Prices use it within a minute.`
          : `${locality} ${pincode} is open. Buyers there can price cars now.`,
      changes: [adminKeys.areas],
      onSuccess: stopEditing,
    },
  );
  const stopEditingRto = () => {
    setEditingRto(null);
    rtoForm.reset(blankRto);
  };
  const saveRto = useAdminMutation(
    ({ city, ...values }: RtoValues) => {
      const rto = { ...values, city: city || null };
      return editingRto ? adminTools().updateRto(rto) : adminTools().addRto(rto);
    },
    {
      success: ({ code }) =>
        editingRto ? `Saved ${code}.` : `Added ${code}. Add its pincodes next.`,
      changes: [adminKeys.areas],
      onSuccess: stopEditingRto,
    },
  );

  const pincodes = areas.data?.pincodes ?? [];
  return {
    loading: areas.isPending,
    failed: areas.isError,
    rtos: areas.data?.rtos ?? [],
    states: areas.data?.states ?? [],
    pincodes: rto ? pincodes.filter((pincode) => pincode.rtoCode === rto) : pincodes,
    rto,
    setRto: (code: string | null) => void setRto(code),
    pincodeForm,
    editing,
    edit: (pincode: Pincode) => {
      setEditing(pincode.pincode);
      pincodeForm.reset({
        ...pincode,
        latitude: pincode.latitude === null ? "" : String(pincode.latitude),
        longitude: pincode.longitude === null ? "" : String(pincode.longitude),
      });
    },
    stopEditing,
    savingPincode: savePincode.isPending,
    onSavePincode: pincodeForm.handleSubmit((values) =>
      savePincode.mutate({
        ...values,
        latitude: Number(values.latitude),
        longitude: Number(values.longitude),
      }),
    ),
    rtoForm,
    editingRto,
    editRto: ({ code, name, district, city }: Rto) => {
      setEditingRto(code);
      rtoForm.reset({ code, name, district, city: city ?? "" });
    },
    stopEditingRto,
    savingRto: saveRto.isPending,
    onSaveRto: rtoForm.handleSubmit((values) => saveRto.mutate(values)),
  };
}

export type AreasState = ReturnType<typeof useAreas>;
