"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useFieldArray, useForm, useWatch } from "react-hook-form";

import { todayInIndia } from "@/lib/dates";
import { useConfirmedSave } from "@/features/admin-shell";
import {
  REQUIRED_OFFER_CHARGES,
  adminKeys,
  adminShowroomsQuery,
  adminTools,
  isLiveApi,
  publishShowroomOffer,
  variantsQuery,
  type QuoteRecord,
} from "@/services/fairquote";
import { offerSchema, type OfferValues } from "../lib/schema";

const blankOffer = (): OfferValues => ({
  showroomId: "",
  variantId: "",
  ownerType: "individual",
  // India's date, not UTC's: before 05:30 IST the UTC date is still yesterday.
  effectiveFrom: todayInIndia(),
  collectedOn: todayInIndia(),
  source: "dealer_quote",
  waitingDays: "",
  insuranceCover: "unknown",
  insuranceYears: "1",
  insuranceAddOns: [],
  notes: "",
  charges: REQUIRED_OFFER_CHARGES.map((code) => ({ code, amountRupees: "" })),
  benefits: [],
});

/** A recorded quote as the form shows it, to correct. */
const valuesOf = (quote: QuoteRecord): OfferValues => ({
  showroomId: quote.showroomId,
  variantId: quote.variantId,
  ownerType: quote.ownerType,
  effectiveFrom: quote.validFrom,
  collectedOn: quote.collectedOn,
  source: quote.source,
  waitingDays: quote.waitingDays === null ? "" : String(quote.waitingDays),
  insuranceCover: quote.insurance?.cover ?? "unknown",
  insuranceYears: String(quote.insurance?.years ?? 1),
  insuranceAddOns: quote.insurance?.addOns ?? [],
  notes: quote.notes ?? "",
  reason: "",
  charges: quote.charges.map((c) => ({ code: c.code, amountRupees: String(c.amountRupees) })),
  benefits: quote.benefits.map((b) => ({
    kind: b.kind,
    description: b.description,
    valueRupees: String(b.valueRupees),
    conditions: b.conditions ?? "",
  })),
});

/** What both a new quote and a correction send. */
const quoteFields = (values: OfferValues) => ({
  collectedOn: values.collectedOn,
  source: values.source,
  waitingDays: values.waitingDays === "" ? null : Number(values.waitingDays),
  insurance:
    values.insuranceCover === "unknown"
      ? null
      : {
          cover: values.insuranceCover,
          years: Number(values.insuranceYears),
          addOns: values.insuranceAddOns,
        },
  notes: values.notes || null,
  charges: values.charges.map((c) => ({ code: c.code, amountRupees: Number(c.amountRupees) })),
  benefits: values.benefits.map((b) => ({
    kind: b.kind,
    description: b.description,
    valueRupees: Number(b.valueRupees),
    conditions: b.conditions || null,
  })),
});

/**
 * State and handlers for <PublishOfferForm>: lists, the form with its rows, and saving a new
 * quote or, with `correcting`, the right version of a recorded one.
 */
export function usePublishOfferForm(correcting: QuoteRecord | null, onDone: () => void) {
  const live = isLiveApi();
  const showrooms = useQuery({ ...adminShowroomsQuery(), enabled: live });
  const variants = useQuery({ ...variantsQuery(), enabled: live });

  const form = useForm<OfferValues>({
    resolver: zodResolver(offerSchema),
    defaultValues: correcting ? valuesOf(correcting) : blankOffer(),
  });
  const charges = useFieldArray({ control: form.control, name: "charges" });
  const benefits = useFieldArray({ control: form.control, name: "benefits" });

  const save = useConfirmedSave(
    (
      values: OfferValues,
      { confirmUnusual },
    ): Promise<{ id: number; supersededId?: number | null }> =>
      correcting
        ? adminTools().correctQuote(
            correcting.id,
            { ...quoteFields(values), reason: values.reason ?? "" },
            confirmUnusual,
          )
        : publishShowroomOffer(
            {
              showroomId: values.showroomId,
              variantId: values.variantId,
              ownerType: values.ownerType,
              effectiveFrom: values.effectiveFrom,
              ...quoteFields(values),
            },
            { confirmUnusual },
          ),
    {
      success: ({ id, supersededId }) => {
        if (correcting) return "Quote corrected. Buyers see it once it is approved.";
        return supersededId
          ? `Recorded quote #${String(id)}; it replaces #${String(supersededId)}. Buyers see it once it is approved.`
          : `Recorded quote #${String(id)}. Buyers see it once it is approved.`;
      },
      changes: [adminKeys.quotes],
      onSuccess: () => {
        if (correcting) return onDone();
        // Keep the showroom and car: the next quote is often the same showroom's other variant.
        const { showroomId, variantId } = form.getValues();
        form.reset({ ...blankOffer(), showroomId, variantId });
      },
    },
  );

  // A showroom sells one brand: offer only its cars (the API refuses the others).
  const showroomId = useWatch({ control: form.control, name: "showroomId" });
  const brand = showrooms.data?.find((showroom) => showroom.id === showroomId)?.brand;

  return {
    live,
    form,
    charges,
    benefits,
    // Quotes are recorded for open showrooms only.
    showrooms: (showrooms.data ?? []).filter((showroom) => showroom.isActive),
    variants: (variants.data ?? []).filter((car) => !brand || car.brand === brand),
    listsFailed: showrooms.isError || variants.isError,
    publishing: save.saving,
    unusual: save.unusual,
    saveAnyway: save.saveAnyway,
    onSubmit: form.handleSubmit((values) => save.submit(values)),
  };
}
