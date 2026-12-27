"use client";

import { Plus, Trash2 } from "lucide-react";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { UnusualAmountNotice } from "@/components/shared/unusual-amount-notice";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { ownerTypeLabel, quotedFor } from "@/lib/owner-type";
import {
  BENEFIT_KINDS,
  OFFER_CHARGE_CODES,
  OFFER_SOURCES,
  OWNER_TYPES,
  type QuoteRecord,
} from "@/services/fairquote";
import { usePublishOfferForm } from "../hooks/use-publish-offer-form";
import { InsuranceFields } from "./insurance-fields";
import { benefitLabel, chargeLabel, sourceLabel } from "../lib/schema";

const chargeOptions = OFFER_CHARGE_CODES.map((code) => ({ value: code, label: chargeLabel[code] }));
const benefitOptions = BENEFIT_KINDS.map((kind) => ({ value: kind, label: benefitLabel[kind] }));
const sourceOptions = OFFER_SOURCES.map((source) => ({
  value: source,
  label: sourceLabel[source],
}));

/** The showroom-quote form (view). Logic lives in usePublishOfferForm. */
export function PublishOfferForm({
  correcting = null,
  onDone = () => undefined,
}: {
  /** The recorded quote to correct; null = a new quote. */
  correcting?: QuoteRecord | null;
  onDone?: () => void;
}) {
  const state = usePublishOfferForm(correcting, onDone);
  const { live, form, charges, benefits, showrooms, variants, listsFailed, publishing, onSubmit } =
    state;
  const { control } = form;
  const chargesError =
    form.formState.errors.charges?.root?.message ?? form.formState.errors.charges?.message;

  return (
    <SectionCard
      title={correcting ? "Correct a quote" : "New showroom quote"}
      description={
        correcting
          ? `${correcting.showroomName}, ${correcting.variantName}, for ${quotedFor[correcting.ownerType]}. The dates stay the same. Wrong showroom, car, buyer or date? Withdraw it and record it again.`
          : "Every line of the showroom's proforma, in rupees. A new quote replaces the showroom's current one for the same kind of buyer from its start date, and stays hidden from buyers until it is approved."
      }
    >
      <Form {...form}>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-8" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            {!correcting && (
              <>
                <SelectField
                  control={control}
                  name="showroomId"
                  label="Showroom"
                  placeholder="Choose a showroom"
                  options={showrooms.map((s) => ({ value: s.id, label: `${s.name} · ${s.area}` }))}
                />
                <SelectField
                  control={control}
                  name="variantId"
                  label="Car and variant"
                  placeholder="Choose a car"
                  options={variants.map((car) => ({ value: car.id, label: car.name }))}
                />
                <SelectField
                  control={control}
                  name="ownerType"
                  label="Made for"
                  options={OWNER_TYPES.map((value) => ({ value, label: ownerTypeLabel[value] }))}
                />
                <TextField
                  control={control}
                  name="effectiveFrom"
                  label="Quote starts on"
                  type="date"
                />
              </>
            )}
            <TextField control={control} name="collectedOn" label="Collected on" type="date" />
            <SelectField control={control} name="source" label="Source" options={sourceOptions} />
            <TextField
              control={control}
              name="waitingDays"
              label="Waiting (days, optional)"
              placeholder="30"
              inputMode="numeric"
            />
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Charges on the proforma</legend>
            {charges.fields.map((row, index) => (
              <div key={row.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
                <SelectField
                  control={control}
                  name={`charges.${index}.code`}
                  label="Charge"
                  options={chargeOptions}
                />
                <TextField
                  control={control}
                  name={`charges.${index}.amountRupees`}
                  label="Amount (₹)"
                  placeholder="0"
                  inputMode="numeric"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove charge"
                  onClick={() => charges.remove(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
            {chargesError && <p className="text-sm font-medium text-destructive">{chargesError}</p>}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={charges.fields.length >= OFFER_CHARGE_CODES.length}
              onClick={() => charges.append({ code: "accessories", amountRupees: "" })}
            >
              <Plus aria-hidden /> Add charge
            </Button>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Offers and benefits (optional)</legend>
            {benefits.fields.map((row, index) => (
              <div key={row.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
                <SelectField
                  control={control}
                  name={`benefits.${index}.kind`}
                  label="Kind"
                  options={benefitOptions}
                />
                <TextField
                  control={control}
                  name={`benefits.${index}.valueRupees`}
                  label="Worth (₹)"
                  placeholder="0"
                  inputMode="numeric"
                />
                <TextField
                  control={control}
                  name={`benefits.${index}.description`}
                  label="Description"
                  placeholder="Year-end cash discount"
                />
                <TextField
                  control={control}
                  name={`benefits.${index}.conditions`}
                  label="Conditions (optional)"
                  placeholder="With exchange only"
                />
                <div className="sm:col-span-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => benefits.remove(index)}
                  >
                    <Trash2 aria-hidden /> Remove
                  </Button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={benefits.fields.length >= 20}
              onClick={() =>
                benefits.append({
                  kind: "cash_discount",
                  description: "",
                  valueRupees: "",
                  conditions: "",
                })
              }
            >
              <Plus aria-hidden /> Add benefit
            </Button>
          </fieldset>

          <InsuranceFields form={form} />

          <TextField control={control} name="notes" label="Notes (optional)" />

          {correcting && <TextField control={control} name="reason" label="What was wrong" />}

          <div className="space-y-4">
            <UnusualAmountNotice
              message={state.unusual}
              pending={publishing}
              onConfirm={state.saveAnyway}
            />
            <div className="flex gap-3">
              <Button type="submit" size="lg" disabled={publishing || !live}>
                {publishing ? "Saving…" : correcting ? "Save correction" : "Record quote"}
              </Button>
              {correcting && (
                <Button type="button" size="lg" variant="ghost" onClick={onDone}>
                  Cancel
                </Button>
              )}
            </div>
            {!live && (
              <p className="mt-2 text-sm text-muted-foreground">
                Connect the FairQuote API (NEXT_PUBLIC_FAIRQUOTE_API_URL) to record quotes.
              </p>
            )}
            {listsFailed && (
              <p className="mt-2 text-sm text-destructive">
                Showrooms or cars didn’t load. Check you’re on the admin network, then reload.
              </p>
            )}
          </div>
        </form>
      </Form>
    </SectionCard>
  );
}
