"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";

import { todayInIndia } from "@/lib/dates";
import {
  REQUIRED_OFFER_CHARGES,
  adminShowroomsQuery,
  isLiveApi,
  publishShowroomOffer,
  variantsQuery,
  type PublishedShowroomOffer,
} from "@/services/fairquote";
import { offerSchema, type OfferValues } from "../lib/schema";

const blankOffer = (): OfferValues => ({
  showroomId: "",
  variantId: "",
  // India's date, not UTC's: before 05:30 IST the UTC date is still yesterday.
  effectiveFrom: todayInIndia(),
  collectedOn: todayInIndia(),
  source: "dealer_quote",
  waitingDays: "",
  notes: "",
  charges: REQUIRED_OFFER_CHARGES.map((code) => ({ code, amountRupees: "" })),
  benefits: [],
});

/** State and handlers for <PublishOfferForm>: lists, the form with its rows, and the publish. */
export function usePublishOfferForm() {
  const live = isLiveApi();
  const showrooms = useQuery({ ...adminShowroomsQuery(), enabled: live });
  const variants = useQuery({ ...variantsQuery(), enabled: live });

  const form = useForm<OfferValues>({
    resolver: zodResolver(offerSchema),
    defaultValues: blankOffer(),
  });
  const charges = useFieldArray({ control: form.control, name: "charges" });
  const benefits = useFieldArray({ control: form.control, name: "benefits" });

  const publish = useMutation({
    mutationFn: (values: OfferValues) =>
      publishShowroomOffer({
        showroomId: values.showroomId,
        variantId: values.variantId,
        effectiveFrom: values.effectiveFrom,
        collectedOn: values.collectedOn,
        source: values.source,
        waitingDays: values.waitingDays === "" ? null : Number(values.waitingDays),
        notes: values.notes || null,
        charges: values.charges.map((c) => ({
          code: c.code,
          amountRupees: Number(c.amountRupees),
        })),
        benefits: values.benefits.map((b) => ({
          kind: b.kind,
          description: b.description,
          valueRupees: Number(b.valueRupees),
          conditions: b.conditions || null,
        })),
      }),
    onSuccess: (published: PublishedShowroomOffer) => {
      toast.success(
        published.supersededId === null
          ? `Recorded quote #${String(published.id)}`
          : `Recorded quote #${String(published.id)}; it replaces #${String(published.supersededId)}`,
      );
      // Keep the showroom and car: the next quote is often the same showroom's other variant.
      const { showroomId, variantId } = form.getValues();
      form.reset({ ...blankOffer(), showroomId, variantId });
    },
    // The API's own wording: overlapping dates, unknown showroom, 403 outside the admin network.
    onError: (error) => toast.error(error.message),
  });

  return {
    live,
    form,
    charges,
    benefits,
    // Quotes are recorded for open showrooms only.
    showrooms: (showrooms.data ?? []).filter((showroom) => showroom.isActive),
    variants: variants.data ?? [],
    listsFailed: showrooms.isError || variants.isError,
    publishing: publish.isPending,
    onSubmit: form.handleSubmit((values) => publish.mutate(values)),
  };
}
