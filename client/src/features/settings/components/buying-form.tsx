"use client";

import { Banknote, Building2, CarFront, Landmark, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import type { BuyingPreferences } from "@/features/account/lib/preferences";
import { PINCODE_PATTERN } from "@/services/fairquote";
import { Field, FormFooter } from "./field";

export function BuyingForm({
  buying,
  onSave,
}: {
  buying: BuyingPreferences;
  onSave: (buying: BuyingPreferences) => Promise<void>;
}) {
  const [draft, setDraft] = useState(buying);
  const [budgetText, setBudgetText] = useState(buying.budgetLakh?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const budgetLakh = budgetText.trim() === "" ? null : Number(budgetText);
  const dirty = JSON.stringify({ ...draft, budgetLakh }) !== JSON.stringify(buying);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!PINCODE_PATTERN.test(draft.pincode)) return setError("Enter a 6-digit pincode.");
    if (budgetLakh !== null && (!Number.isFinite(budgetLakh) || budgetLakh <= 0)) {
      return setError("Enter your budget in lakh, like 18.5, or leave it empty.");
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({ ...draft, budgetLakh });
      toast.success("Buying preferences saved");
    } catch {
      toast.error("Couldn’t save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      id="buying"
      icon={CarFront}
      title="Buying preferences"
      description="The fair price calculator starts from these. Saved to your account, so they follow you to any device."
    >
      <form
        onSubmit={(event) => void submit(event)}
        noValidate
        className="grid gap-5 sm:grid-cols-2"
      >
        <Field
          id="buying-pincode"
          label="Showroom pincode"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          value={draft.pincode}
          onChange={(event) =>
            setDraft({ ...draft, pincode: event.target.value.replace(/\D/g, "") })
          }
          hint="Road tax and fees depend on the RTO for this pincode."
        />
        <Field
          id="buying-budget"
          label="On-road budget (₹ lakh)"
          inputMode="decimal"
          placeholder="e.g. 18.5"
          value={budgetText}
          onChange={(event) => setBudgetText(event.target.value)}
          hint="Optional. The dashboard shows how a car compares."
        />
        <SegmentedControl
          label="Buying as"
          value={draft.ownerType}
          onValueChange={(ownerType) => setDraft({ ...draft, ownerType })}
          options={[
            { value: "individual", label: "Individual", icon: UserRound },
            { value: "company", label: "Company", icon: Building2 },
          ]}
        />
        <SegmentedControl
          label="Payment"
          value={draft.payment}
          onValueChange={(payment) => setDraft({ ...draft, payment })}
          options={[
            { value: "cash", label: "Cash", icon: Banknote },
            { value: "loan", label: "Loan", icon: Landmark },
          ]}
        />
        {error && (
          <p role="alert" className="text-sm text-danger sm:col-span-2">
            {error}
          </p>
        )}
        <div className="sm:col-span-2">
          <FormFooter dirty={dirty}>
            <Button type="submit" disabled={!dirty || saving}>
              Save preferences
            </Button>
          </FormFooter>
        </div>
      </form>
    </SectionCard>
  );
}
