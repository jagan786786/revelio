"use client";

import { useWatch } from "react-hook-form";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { formatDay } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import type { RulePreview, TaxRule } from "@/services/fairquote";
import { useRuleChangeForm } from "../hooks/use-rule-change-form";

/** Step 1: the change. Step 2: what it does to real cars. Only then can it be saved. */
export function RuleChangeForm({ rule, onDone }: { rule: TaxRule; onDone: () => void }) {
  const state = useRuleChangeForm(rule, onDone);
  const { form, onPreview, previewing, preview } = state;
  const { control } = form;
  const ends = useWatch({ control, name: "ends" });

  if (preview) return <PreviewStep preview={preview} state={state} />;

  const sameEnd =
    rule.validUntil === null ? "Never, like now" : `As now: before ${formatDay(rule.validUntil)}`;
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void onPreview(event)}
        className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2"
        noValidate
      >
        <TextField
          control={control}
          name="amount"
          label={rule.charge.kind === "percent" ? "New rate (% of ex-showroom)" : "New amount (₹)"}
          inputMode="decimal"
        />
        <TextField control={control} name="effectiveFrom" label="Starts on" type="date" />
        <SelectField
          control={control}
          name="ends"
          label="Ends"
          options={[
            { value: "same", label: sameEnd },
            ...(rule.validUntil === null ? [] : [{ value: "never", label: "Never" }]),
            { value: "date", label: "On a date" },
          ]}
        />
        {ends === "date" && (
          <TextField
            control={control}
            name="effectiveUntil"
            label="First day without it"
            type="date"
          />
        )}
        <TextField
          control={control}
          name="issuingAuthority"
          label="Issued by"
          placeholder="Transport Department, Government of Telangana"
          className="sm:col-span-2"
        />
        <TextField
          control={control}
          name="sourceReference"
          label="Source"
          placeholder="G.O. Ms. No. 12, Transport Dept"
          className="sm:col-span-2"
        />
        <TextField
          control={control}
          name="notes"
          label="Notes (optional)"
          className="sm:col-span-2"
        />
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" size="sm" disabled={previewing}>
            {previewing ? "Working it out…" : "See what changes"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}

const signed = (rupees: number) => `${rupees > 0 ? "+" : "−"}${formatRupees(Math.abs(rupees))}`;

function PreviewStep({
  preview,
  state,
}: {
  preview: RulePreview;
  state: ReturnType<typeof useRuleChangeForm>;
}) {
  const { changes, unchanged, place, asOf } = preview;
  return (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-4 text-sm">
      {place === null ? (
        <p>We cover no pincode where this rule applies, so no price changes.</p>
      ) : changes.length === 0 ? (
        <p>
          {state.sameCharge
            ? "The charge stays the same; only its dates change."
            : "No car’s price changes. Check that this is the rule you meant."}
        </p>
      ) : (
        <>
          <p>
            On {formatDay(asOf)} in {place.locality}, fixed charges change for {changes.length}{" "}
            {changes.length === 1 ? "car" : "cars"}
            {unchanged > 0 && ` and stay the same for ${String(unchanged)}`}:
          </p>
          <ul className="space-y-1.5 tabular-nums">
            {changes.map((change) => (
              <li key={change.carId} className="flex flex-wrap justify-between gap-x-4">
                <span>{change.carName}</span>
                <span>
                  {formatRupees(change.beforeRupees)} to {formatRupees(change.afterRupees)}{" "}
                  <strong>({signed(change.afterRupees - change.beforeRupees)})</strong>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="flex gap-2">
        <Button size="sm" disabled={state.saving} onClick={state.save}>
          {state.saving ? "Saving…" : "Save the change"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => state.change()}>
          Back
        </Button>
      </div>
    </div>
  );
}
