"use client";

import { Plus, Receipt, Trash2 } from "lucide-react";

import { SelectField, TextField } from "@/components/shared/form-fields";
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
import { chargeLabel } from "@/lib/charge-labels";
import { OFFER_CHARGE_CODES } from "@/services/fairquote";
import { usePurchaseForm } from "../hooks/use-purchase-form";
import type { StartingPoint } from "../lib/from-quote";

const chargeOptions = OFFER_CHARGE_CODES.map((code) => ({ value: code, label: chargeLabel[code] }));

/** What they paid, starting from the quote they accepted. Loaded when it is opened. */
export default function PurchaseForm({
  start,
  keyFor,
  onClose,
}: {
  start: StartingPoint;
  /** The Idempotency-Key for a content; it outlives this form. */
  keyFor: (content: unknown) => string;
  onClose: () => void;
}) {
  const state = usePurchaseForm(start, keyFor, onClose);
  const { form, charges, sending, onSubmit } = state;
  const { control } = form;
  return (
    <SectionCard
      icon={Receipt}
      title={`What you paid for the ${start.variantName}`}
      description="We filled in your quote. Change what is different on the final invoice."
    >
      <Form {...form}>
        <form onSubmit={(event) => void onSubmit(event)} className="space-y-6" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            {start.showroomName === null ? (
              <SelectField
                control={control}
                name="showroomId"
                label="Showroom you bought it from"
                placeholder="Choose the showroom"
                options={state.showrooms.map((one) => ({
                  value: one.id,
                  label: `${one.name} · ${one.area}`,
                }))}
                description={
                  state.showroomsFailed ? "The showrooms didn’t load. Reload the page." : undefined
                }
              />
            ) : (
              <p className="self-center text-sm">
                Bought from <strong>{start.showroomName}</strong>
              </p>
            )}
            <TextField control={control} name="boughtOn" label="Date on the invoice" type="date" />
            <TextField
              control={control}
              name="bookedOn"
              label="Booked on (optional)"
              type="date"
              description="With both dates we can show how long delivery really takes."
            />
            <TextField
              control={control}
              name="deliveredOn"
              label="Delivered on (optional)"
              type="date"
            />
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Charges on the invoice</legend>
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
                  name={`charges.${index}.amount`}
                  label="Amount (₹)"
                  inputMode="numeric"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove charge"
                  disabled={charges.fields.length === 1}
                  onClick={() => charges.remove(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={charges.fields.length >= OFFER_CHARGE_CODES.length}
              onClick={() => charges.append({ code: "accessories", amount: "" })}
            >
              <Plus aria-hidden /> Add charge
            </Button>
          </fieldset>

          <fieldset className="grid gap-5 sm:grid-cols-3">
            <legend className="mb-3 text-sm font-semibold">
              Money off (₹, leave empty if none)
            </legend>
            <TextField control={control} name="cash" label="Cash discount" inputMode="numeric" />
            <TextField
              control={control}
              name="exchange"
              label="For your old car"
              inputMode="numeric"
            />
            <TextField
              control={control}
              name="corporate"
              label="Corporate discount"
              inputMode="numeric"
            />
          </fieldset>

          <TextField
            control={control}
            name="evidenceRef"
            label="Which paper shows this?"
            placeholder="Tax invoice INV-2026-0412"
            description="The invoice number, so that we can check it. Leave out names, phone numbers and addresses."
          />

          <FormField
            control={control}
            name="consent"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-start gap-2">
                  <FormControl>
                    <input
                      type="checkbox"
                      className="mt-1 size-4 accent-primary"
                      checked={Boolean(field.value)}
                      onChange={(event) => field.onChange(event.target.checked)}
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormLabel className="font-normal leading-snug">
                    FairQuote may check these amounts and use them, without my name, in its market
                    figures. I can take this back at any time.
                  </FormLabel>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="flex gap-3">
            <Button type="submit" disabled={sending}>
              {sending ? "Sending…" : "Share what I paid"}
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      </Form>
    </SectionCard>
  );
}
