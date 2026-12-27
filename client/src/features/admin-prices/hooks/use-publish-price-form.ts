"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { useConfirmedSave } from "@/features/admin-shell";
import {
  adminKeys,
  publishExShowroomPrice,
  statesQuery,
  variantsQuery,
} from "@/services/fairquote";
import { publishPriceSchema, type PublishPriceValues } from "../lib/schema";

/** State and handlers for <PublishPriceForm>: the form, the car list and the publish call. */
export function usePublishPriceForm() {
  const { data: variants = [] } = useQuery(variantsQuery());
  const { data: states = [] } = useQuery(statesQuery());

  const form = useForm<PublishPriceValues>({
    resolver: zodResolver(publishPriceSchema),
    defaultValues: {
      variantId: "",
      stateCode: "",
      amountRupees: "",
      effectiveFrom: "",
      source: "",
      sourceUrl: "",
    },
  });

  const save = useConfirmedSave(
    (values: PublishPriceValues, confirmation) =>
      publishExShowroomPrice(
        {
          ...values,
          amountRupees: Number(values.amountRupees),
          sourceUrl: values.sourceUrl || null,
        },
        confirmation,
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
    states,
    publishing: save.saving,
    unusual: save.unusual,
    publishAnyway: save.saveAnyway,
    onSubmit: form.handleSubmit((values) => save.submit(values)),
  };
}
