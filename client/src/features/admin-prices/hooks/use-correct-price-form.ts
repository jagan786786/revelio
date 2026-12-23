"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { useConfirmedSave } from "@/features/admin-shell";
import { adminKeys, adminTools, type PriceRecord } from "@/services/fairquote";
import { correctPriceSchema, type CorrectPriceValues } from "../lib/schema";

/** State and handlers for <CorrectPriceForm>. */
export function useCorrectPriceForm(price: PriceRecord, onDone: () => void) {
  const form = useForm<CorrectPriceValues>({
    resolver: zodResolver(correctPriceSchema),
    defaultValues: {
      amountRupees: String(price.amountRupees),
      source: price.source,
      sourceUrl: price.sourceUrl ?? "",
      reason: "",
    },
  });
  const save = useConfirmedSave(
    (values: CorrectPriceValues, confirmUnusual) =>
      adminTools().correctPrice(price.id, {
        amountRupees: Number(values.amountRupees),
        source: values.source,
        sourceUrl: values.sourceUrl || null,
        reason: values.reason,
        confirmUnusual,
      }),
    {
      success: () => "Price corrected. Buyers see the new one now.",
      changes: [adminKeys.prices],
      onSuccess: onDone,
    },
  );
  return { form, ...save, onSubmit: form.handleSubmit((values) => save.submit(values)) };
}
