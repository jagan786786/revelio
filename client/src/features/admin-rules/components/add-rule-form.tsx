"use client";

import { useWatch } from "react-hook-form";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { CHARGE_COMPONENTS, componentLabel } from "@/lib/describe-tax-rule";
import { ownerTypeLabel } from "@/lib/owner-type";
import { FUELS, OWNER_TYPES } from "@/services/fairquote";
import { useAddRuleForm } from "../hooks/use-add-rule-form";
import { ANY } from "../lib/new-rule";

type State = { code: string; name: string };

/** What the charge is, which cars and buyers it is for, and when. */
export function AddRuleForm({ states, onDone }: { states: State[]; onDone: () => void }) {
  const { form, saving, onSubmit } = useAddRuleForm(states[0]?.code ?? "", onDone);
  const { control } = form;
  const kind = useWatch({ control, name: "kind" });
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="grid gap-4 border-b bg-muted/30 px-5 py-4 sm:grid-cols-2 sm:px-6"
        noValidate
      >
        <SelectField
          control={control}
          name="stateCode"
          label="Where"
          options={[
            ...states.map(({ code, name }) => ({ value: code, label: name })),
            { value: "IN", label: "All of India" },
          ]}
        />
        <SelectField
          control={control}
          name="component"
          label="Charge"
          options={CHARGE_COMPONENTS.map((value) => ({ value, label: componentLabel(value) }))}
        />
        <SelectField
          control={control}
          name="kind"
          label="Worked out as"
          options={[
            { value: "percent", label: "A share of ex-showroom (%)" },
            { value: "fixed", label: "A fixed amount (₹)" },
          ]}
        />
        <TextField
          control={control}
          name="amount"
          label={kind === "percent" ? "Rate (%)" : "Amount (₹)"}
          inputMode="decimal"
        />
        <SelectField
          control={control}
          name="ownerType"
          label="Buyer"
          options={[
            { value: ANY, label: "Everyone" },
            ...OWNER_TYPES.map((value) => ({ value, label: ownerTypeLabel[value] })),
          ]}
        />
        <SelectField
          control={control}
          name="fuel"
          label="Fuel"
          options={[
            { value: ANY, label: "Every fuel" },
            ...FUELS.map((value) => ({
              value,
              label: value === "cng" ? "CNG" : value[0]!.toUpperCase() + value.slice(1),
            })),
          ]}
        />
        <TextField
          control={control}
          name="priceMin"
          label="Ex-showroom from (₹, optional)"
          inputMode="numeric"
        />
        <TextField
          control={control}
          name="priceMax"
          label="Up to, not including (₹, optional)"
          inputMode="numeric"
        />
        <SelectField
          control={control}
          name="paymentMode"
          label="Paid by"
          options={[
            { value: ANY, label: "Cash or loan" },
            { value: "cash", label: "Cash" },
            { value: "loan", label: "Loan" },
          ]}
        />
        <SelectField
          control={control}
          name="isException"
          label="If another rule covers the same cars"
          options={[
            { value: "no", label: "Tell me, don’t save" },
            { value: "yes", label: "This one wins (a waiver)" },
          ]}
        />
        <TextField control={control} name="effectiveFrom" label="Starts on" type="date" />
        <TextField
          control={control}
          name="effectiveUntil"
          label="First day without it (optional)"
          type="date"
        />
        <TextField
          control={control}
          name="issuingAuthority"
          label="Issued by"
          placeholder="Transport Department, Government of Telangana"
        />
        <TextField
          control={control}
          name="sourceReference"
          label="Source"
          placeholder="G.O. Ms. No. 12, Transport Dept"
        />
        <TextField control={control} name="notes" label="Notes (optional)" />
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving…" : "Add rule"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
