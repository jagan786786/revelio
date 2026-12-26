"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";

import { AmountInput } from "@/components/shared/amount-input";
import { FilterSelect } from "@/components/shared/filter-select";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { benefitLabel, chargeLabel } from "@/lib/charge-labels";
import { addDays, formatDay, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import {
  BENEFIT_KINDS,
  OFFER_CHARGE_CODES,
  quoteRequests,
  type BenefitKind,
  type DealerRequestDetail,
} from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";
import {
  draftFrom,
  payableOf,
  problemWith,
  toQuotation,
  type QuotationDraft,
} from "../lib/quotation-draft";

const benefitOptions = BENEFIT_KINDS.map((kind) => ({ value: kind, label: benefitLabel[kind] }));

/** A price, or the next version of it. The earlier one stays as it was, and the buyer sees both. */
export function QuotationForm({
  request,
  onDone,
}: {
  request: DealerRequestDetail;
  onDone: () => void;
}) {
  const id = useId();
  const earlier = request.versions[0];
  const deadlineDay = todayInIndia(new Date(request.deadline));
  const [draft, setDraft] = useState(() =>
    draftFrom(earlier, earlier?.validUntil ?? addDays(deadlineDay, 7)),
  );
  const [problem, setProblem] = useState<string | null>(null);
  const change = (part: Partial<QuotationDraft>) => setDraft({ ...draft, ...part });
  const send = useDealerMutation(
    () => quoteRequests().sendQuotation(request.id, earlier?.version ?? 0, toQuotation(draft)),
    "Your price is with the buyer",
    onDone,
  );
  const changeBenefit = (index: number, part: Partial<QuotationDraft["benefits"][number]>) =>
    change({ benefits: draft.benefits.map((b, n) => (n === index ? { ...b, ...part } : b)) });

  return (
    <SectionCard
      title={earlier ? "Change your price" : "Your price"}
      description="Only this buyer sees it. It isn’t shown on the Showrooms page."
    >
      <form
        aria-label="Your price"
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          const found = problemWith(draft);
          setProblem(found);
          if (!found) send.mutate();
        }}
      >
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">Charges (₹). Leave ₹0 if there is none.</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {OFFER_CHARGE_CODES.map((code) => (
              <div key={code} className="space-y-1.5">
                <Label htmlFor={`${id}-${code}`}>{chargeLabel[code]}</Label>
                <AmountInput
                  id={`${id}-${code}`}
                  amount={draft.amounts[code]}
                  onAmountChange={(amount) =>
                    change({ amounts: { ...draft.amounts, [code]: amount } })
                  }
                  className="tabular-nums"
                />
              </div>
            ))}
          </div>
        </fieldset>
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">Discounts and extras (optional)</legend>
          {draft.benefits.map((benefit, index) => (
            <div key={index} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
              <FilterSelect
                label={`Kind of benefit ${String(index + 1)}`}
                allLabel="Choose"
                value={benefit.kind}
                onChange={(kind) => kind && changeBenefit(index, { kind: kind as BenefitKind })}
                options={benefitOptions}
              />
              <AmountInput
                aria-label={`Worth of benefit ${String(index + 1)} (₹)`}
                amount={benefit.value}
                onAmountChange={(value) => changeBenefit(index, { value })}
              />
              <Input
                aria-label={`Description of benefit ${String(index + 1)}`}
                placeholder="Year-end discount"
                maxLength={200}
                value={benefit.description}
                onChange={(event) => changeBenefit(index, { description: event.target.value })}
              />
              <Input
                aria-label={`Who gets benefit ${String(index + 1)}`}
                placeholder="Who gets it, if not everyone"
                maxLength={300}
                value={benefit.conditions}
                onChange={(event) => changeBenefit(index, { conditions: event.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="justify-self-start"
                onClick={() => change({ benefits: draft.benefits.filter((_, n) => n !== index) })}
              >
                <Trash2 /> Remove
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={draft.benefits.length >= 20}
            onClick={() =>
              change({
                benefits: [
                  ...draft.benefits,
                  { kind: "cash_discount", description: "", value: 0, conditions: "" },
                ],
              })
            }
          >
            <Plus /> Add one
          </Button>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-waiting`}>Delivery in (days, optional)</Label>
            <Input
              id={`${id}-waiting`}
              inputMode="numeric"
              value={draft.waitingDays}
              onChange={(event) => change({ waitingDays: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-until`}>The price stands until</Label>
            <Input
              id={`${id}-until`}
              type="date"
              min={deadlineDay}
              value={draft.validUntil}
              onChange={(event) => change({ validUntil: event.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              At least {formatDay(deadlineDay)}, when the buyer compares.
            </p>
          </div>
        </div>
        <p className="font-bold">
          On-road for everyone:{" "}
          <span className="tabular-nums">{formatRupees(payableOf(draft))}</span>
        </p>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        <div className="flex gap-3">
          <Button type="submit" disabled={send.isPending}>
            {send.isPending ? "Sending…" : earlier ? "Send the new price" : "Send to the buyer"}
          </Button>
          {earlier && (
            <Button type="button" variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </SectionCard>
  );
}
