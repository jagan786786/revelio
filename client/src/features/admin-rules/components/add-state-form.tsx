"use client";

import { MapPlus } from "lucide-react";

import { TextField } from "@/components/shared/form-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useAddStateForm } from "../hooks/use-add-state-form";

/** Opening a state. Its rules, RTOs, pincodes and prices come after. */
export function AddStateForm({
  waiting,
}: {
  /** States buyers can already choose, that have no rates yet. */
  waiting: { code: string; name: string }[];
}) {
  const { form, saving, pick, onSubmit } = useAddStateForm();
  const { control } = form;
  return (
    <SectionCard
      icon={MapPlus}
      title="Start a state"
      description="First its insurance range here, then its road tax and registration fee above, then car prices for it. Buyers there see no price until all of them exist."
    >
      {waiting.length > 0 && (
        <div className="mb-5">
          <p className="mb-2 text-sm text-muted-foreground">
            Buyers can already choose these, but they have no rates yet:
          </p>
          <div className="flex flex-wrap gap-2">
            {waiting.map((state) => (
              <Button
                key={state.code}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => pick(state)}
              >
                {state.name}
              </Button>
            ))}
          </div>
        </div>
      )}
      <Form {...form}>
        <form
          onSubmit={(event) => void onSubmit(event)}
          className="grid gap-5 sm:grid-cols-2"
          noValidate
        >
          <TextField control={control} name="name" label="State" placeholder="Karnataka" />
          <TextField
            control={control}
            name="code"
            label="Code, as on number plates"
            placeholder="KA"
          />
          <TextField
            control={control}
            name="lowPercent"
            label="Insurance, low end (% of ex-showroom)"
            inputMode="decimal"
          />
          <TextField
            control={control}
            name="highPercent"
            label="Insurance, high end (%)"
            inputMode="decimal"
          />
          <TextField
            control={control}
            name="source"
            label="Source of the insurance range"
            className="sm:col-span-2"
          />
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline" disabled={saving}>
              {saving ? "Saving…" : "Start state"}
            </Button>
          </div>
        </form>
      </Form>
    </SectionCard>
  );
}
