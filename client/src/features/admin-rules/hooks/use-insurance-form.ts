"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { useAdminMutation } from "@/features/admin-shell";
import { addDays, todayInIndia } from "@/lib/dates";
import { adminKeys, adminTools, type InsuranceBand } from "@/services/fairquote";
import { insuranceSchema, type InsuranceValues } from "../lib/schema";

/** A new insurance range for the state of `band`. */
export function useInsuranceForm(band: InsuranceBand, onDone: () => void) {
  const form = useForm<InsuranceValues>({
    resolver: zodResolver(insuranceSchema),
    defaultValues: {
      lowPercent: String(band.lowPercent),
      highPercent: String(band.highPercent),
      effectiveFrom: addDays(todayInIndia(), 1),
      source: "",
    },
  });
  const save = useAdminMutation(
    (values: InsuranceValues) =>
      adminTools().replaceInsurance({
        stateCode: band.stateCode,
        lowPercent: Number(values.lowPercent),
        highPercent: Number(values.highPercent),
        effectiveFrom: values.effectiveFrom,
        source: values.source,
      }),
    {
      success: () => "Saved. It starts on its date, and you can undo it here.",
      changes: [adminKeys.rules],
      onSuccess: onDone,
    },
  );
  return {
    form,
    saving: save.isPending,
    onSubmit: form.handleSubmit((values) => save.mutate(values)),
  };
}
