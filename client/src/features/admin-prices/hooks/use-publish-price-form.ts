"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { useConfirmedSave } from "@/features/admin-shell";
import {
  adminKeys,
  cars,
  isLiveApi,
  publishExShowroomPrice,
  variantsQuery,
} from "@/services/fairquote";
import { publishPriceSchema, type PublishPriceValues } from "../lib/schema";

/** State and handlers for <PublishPriceForm>: the form, the car list and the publish call. */
export function usePublishPriceForm() {
  const live = isLiveApi();
  const { data: liveVariants } = useQuery({ ...variantsQuery(), enabled: live });
  const variants = liveVariants && liveVariants.length > 0 ? liveVariants : cars;

  const form = useForm<PublishPriceValues>({
    resolver: zodResolver(publishPriceSchema),
    defaultValues: {
      variantId: variants[0]?.id ?? "",
      stateCode: "TG",
      amountRupees: "",
      effectiveFrom: "",
      source: "",
      sourceUrl: "",
    },
  });

  const save = useConfirmedSave(
    (values: PublishPriceValues, confirmUnusual) =>
      publishExShowroomPrice(
        {
          ...values,
          amountRupees: Number(values.amountRupees),
          sourceUrl: values.sourceUrl || null,
        },
        { confirmUnusual },
      ),
    {
      success: (published) =>
        published.supersededId === null
          ? `Published price #${String(published.id)}`
          : `Published price #${String(published.id)}; it replaces #${String(published.supersededId)}`,
      changes: [adminKeys.prices, adminKeys.cars],
      onSuccess: () =>
        form.reset({
          ...form.getValues(),
          amountRupees: "",
          effectiveFrom: "",
          source: "",
          sourceUrl: "",
        }),
    },
  );

  return {
    form,
    variants,
    live,
    publishing: save.saving,
    unusual: save.unusual,
    publishAnyway: save.saveAnyway,
    onSubmit: form.handleSubmit((values) => save.submit(values)),
  };
}
