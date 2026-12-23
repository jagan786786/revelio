"use client";

import { TextField } from "@/components/shared/form-fields";
import { UnusualAmountNotice } from "@/components/shared/unusual-amount-notice";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import type { PriceRecord } from "@/services/fairquote";
import { useCorrectPriceForm } from "../hooks/use-correct-price-form";

/** Replaces a wrong price on the same dates. */
export function CorrectPriceForm({ price, onDone }: { price: PriceRecord; onDone: () => void }) {
  const { form, onSubmit, saving, unusual, saveAnyway } = useCorrectPriceForm(price, onDone);
  const { control } = form;
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2"
        noValidate
      >
        <TextField
          control={control}
          name="amountRupees"
          label="Right price (₹)"
          inputMode="numeric"
          description="The dates stay the same. Wrong date? Withdraw it and publish again."
        />
        <TextField control={control} name="reason" label="What was wrong" />
        <TextField control={control} name="source" label="Source" />
        <TextField control={control} name="sourceUrl" label="Source link (optional)" type="url" />
        <div className="space-y-3 sm:col-span-2">
          <UnusualAmountNotice message={unusual} pending={saving} onConfirm={saveAnyway} />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving…" : "Save correction"}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );
}
