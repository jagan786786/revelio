"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import {
  cars,
  isLiveApi,
  publishExShowroomPrice,
  variantsQuery,
  type PublishedExShowroomPrice,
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

  const publish = useMutation({
    mutationFn: (values: PublishPriceValues) =>
      publishExShowroomPrice({
        ...values,
        amountRupees: Number(values.amountRupees),
        sourceUrl: values.sourceUrl || null,
      }),
    onSuccess: (published: PublishedExShowroomPrice) => {
      toast.success(
        published.supersededId === null
          ? `Published price #${String(published.id)}`
          : `Published price #${String(published.id)}; it replaces #${String(published.supersededId)}`,
      );
      form.reset({
        ...form.getValues(),
        amountRupees: "",
        effectiveFrom: "",
        source: "",
        sourceUrl: "",
      });
    },
    // The API's own wording: "already starts on…", "must start after…", 403 for non-admins.
    onError: (error) => toast.error(error.message),
  });

  return {
    form,
    variants,
    live,
    publishing: publish.isPending,
    onSubmit: form.handleSubmit((values) => publish.mutate(values)),
  };
}
