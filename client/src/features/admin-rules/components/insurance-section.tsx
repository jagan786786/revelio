"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useWatch } from "react-hook-form";

import { TextField } from "@/components/shared/form-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { formatPeriod } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import type { InsuranceBand } from "@/services/fairquote";
import { useInsuranceForm } from "../hooks/use-insurance-form";

/** What insurance usually costs, as a share of the ex-showroom price. */
export function InsuranceSection({
  bands,
  undoing,
  onUndo,
}: {
  bands: InsuranceBand[];
  undoing: boolean;
  onUndo: (id: number) => void;
}) {
  const [changingId, setChangingId] = useState<number | null>(null);
  // Each state has its own; within one, the newest comes last.
  const versions = (band: InsuranceBand) =>
    bands.filter((other) => other.stateCode === band.stateCode);
  const isLatest = (band: InsuranceBand) => versions(band).at(-1) === band;
  return (
    <SectionCard
      icon={ShieldCheck}
      title="Insurance range"
      description="Comprehensive with zero depreciation, as a share of the ex-showroom price."
      bodyClassName="p-0 sm:p-0"
    >
      <ul className="divide-y">
        {bands.map((band) => (
          <li key={band.id} className="space-y-3 px-5 py-3 sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
              <div>
                <p className="font-semibold tabular-nums">
                  {band.stateCode}: {band.lowPercent}% to {band.highPercent}%
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatPeriod(band.validFrom, band.validUntil)} · {band.source}
                </p>
              </div>
              {isLatest(band) && changingId !== band.id && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setChangingId(band.id)}>
                    Change
                  </Button>
                  {versions(band).length > 1 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={undoing}
                      onClick={() => onUndo(band.id)}
                    >
                      Undo
                    </Button>
                  )}
                </div>
              )}
            </div>
            {changingId === band.id && (
              <InsuranceForm band={band} onDone={() => setChangingId(null)} />
            )}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

const EXAMPLE_PRICE = 10_00_000;

function InsuranceForm({ band, onDone }: { band: InsuranceBand; onDone: () => void }) {
  const { form, saving, onSubmit } = useInsuranceForm(band, onDone);
  const { control } = form;
  const [low, high] = useWatch({ control, name: ["lowPercent", "highPercent"] });
  const share = (percent: string) => formatRupees((EXAMPLE_PRICE * (Number(percent) || 0)) / 100);
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2"
        noValidate
      >
        <TextField control={control} name="lowPercent" label="Low end (%)" inputMode="decimal" />
        <TextField control={control} name="highPercent" label="High end (%)" inputMode="decimal" />
        <TextField control={control} name="effectiveFrom" label="Starts on" type="date" />
        <TextField control={control} name="source" label="Source" />
        <p className="text-sm text-muted-foreground sm:col-span-2">
          For a {formatRupees(EXAMPLE_PRICE)} car: {share(low)} to {share(high)}.
        </p>
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving…" : "Save range"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
