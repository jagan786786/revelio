"use client";

import { useMutation } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { auditQuote, summarizeQuote, type SavedQuote } from "@/services/fairquote";
import { useSaveQuote } from "../hooks/use-saved-quotes";

/** The same quote against today's fair price: shown first, kept only if the buyer says so. */
export function Recheck({ quote, onSaved }: { quote: SavedQuote; onSaved: () => void }) {
  const check = useMutation({
    mutationFn: () => auditQuote(quote.check),
    onError: (error) => toast.error(error.message),
  });
  const save = useSaveQuote(quote, () => {
    check.reset();
    onSaved();
  });
  const today = check.data;
  const before = summarizeQuote(quote.check.lines).overcharge;
  const now = today && summarizeQuote(today.lines).overcharge;
  return (
    <SectionCard
      id="recheck"
      title="Prices move"
      description="Check this quote against today’s fair price."
    >
      {!today || now === undefined ? (
        <Button variant="outline" disabled={check.isPending} onClick={() => check.mutate()}>
          <RefreshCw /> {check.isPending ? "Checking…" : "Check again"}
        </Button>
      ) : (
        <div className="space-y-3 text-sm">
          <p>
            Fair on-road today: {formatLakhRange(today.fair.fairLow, today.fair.fairHigh)}.{" "}
            {now === before
              ? `Still ${formatRupees(now)} above fair.`
              : `${formatRupees(now)} above fair now, ${formatRupees(before)} when you saved it.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={save.isPending}
              onClick={() => save.mutate({ check: today, details: quote.details })}
            >
              Save as version {quote.currentVersion + 1}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => check.reset()}>
              Don’t save
            </Button>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
