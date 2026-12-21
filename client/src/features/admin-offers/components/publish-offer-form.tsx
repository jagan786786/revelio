"use client";

import { Plus, Trash2 } from "lucide-react";
import type { Control, FieldPath } from "react-hook-form";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BENEFIT_KINDS, OFFER_CHARGE_CODES, OFFER_SOURCES } from "@/services/fairquote";
import { usePublishOfferForm } from "../hooks/use-publish-offer-form";
import { benefitLabel, chargeLabel, sourceLabel, type OfferValues } from "../lib/schema";

type Option = { value: string; label: string };

/** One labelled select bound to the form (keeps the view free of repeated Radix markup). */
function SelectField({
  control,
  name,
  label,
  options,
  placeholder,
  className,
}: {
  control: Control<OfferValues>;
  name: FieldPath<OfferValues>;
  label: string;
  options: Option[];
  placeholder?: string;
  className?: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <Select value={String(field.value)} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function TextField({
  control,
  name,
  label,
  type = "text",
  placeholder,
  className,
}: {
  control: Control<OfferValues>;
  name: FieldPath<OfferValues>;
  label: string;
  type?: "text" | "date";
  placeholder?: string;
  className?: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              onChange={field.onChange}
              value={String(field.value ?? "")}
              type={type}
              placeholder={placeholder}
              inputMode={placeholder && /^\d+$/.test(placeholder) ? "numeric" : undefined}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

const chargeOptions = OFFER_CHARGE_CODES.map((code) => ({ value: code, label: chargeLabel[code] }));
const benefitOptions = BENEFIT_KINDS.map((kind) => ({ value: kind, label: benefitLabel[kind] }));
const sourceOptions = OFFER_SOURCES.map((source) => ({
  value: source,
  label: sourceLabel[source],
}));

/** The showroom-quote form (view). Logic lives in usePublishOfferForm. */
export function PublishOfferForm() {
  const { live, form, charges, benefits, showrooms, variants, listsFailed, publishing, onSubmit } =
    usePublishOfferForm();
  const { control } = form;
  const chargesError =
    form.formState.errors.charges?.root?.message ?? form.formState.errors.charges?.message;

  return (
    <SectionCard
      title="New showroom quote"
      description="Every line of the showroom's proforma, in rupees. A new quote replaces the showroom's current one from its start date."
    >
      <Form {...form}>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-8" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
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
            <TextField control={control} name="effectiveFrom" label="Quote starts on" type="date" />
            <TextField control={control} name="collectedOn" label="Collected on" type="date" />
            <SelectField control={control} name="source" label="Source" options={sourceOptions} />
            <TextField
              control={control}
              name="waitingDays"
              label="Waiting (days, optional)"
              placeholder="30"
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

          <TextField control={control} name="notes" label="Notes (optional)" />

          <div>
            <Button type="submit" size="lg" disabled={publishing || !live}>
              {publishing ? "Recording…" : "Record quote"}
            </Button>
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
