"use client";

import { History } from "lucide-react";

import { FilterSelect } from "@/components/shared/filter-select";
import { LoadMore } from "@/components/shared/load-more";
import { ReasonPrompt } from "@/components/shared/reason-prompt";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ListState, VersionBadge } from "@/features/admin-shell";
import { formatDay, formatPeriod } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { describeInsurance } from "@/lib/insurance-labels";
import { quotedFor } from "@/lib/owner-type";
import type { QuoteRecord, ReviewDecision } from "@/services/fairquote";
import { useQuoteHistory } from "../hooks/use-quote-history";
import { QuoteReview } from "./quote-review";
import { benefitLabel, chargeLabel, sourceLabel } from "../lib/schema";

/** Every recorded quote, newest first, with fixes for a wrong one. */
export function QuoteHistory({ onCorrect }: { onCorrect: (quote: QuoteRecord) => void }) {
  const state = useQuoteHistory();
  const { list, withdrawingId, askWithdraw, reviewingId } = state;
  return (
    <SectionCard
      icon={History}
      title="Recorded quotes"
      description="A wrong quote is corrected or withdrawn, never deleted."
      bodyClassName="p-0 sm:p-0"
    >
      <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3 sm:px-6">
        <FilterSelect
          label="Showroom"
          allLabel="All showrooms"
          value={state.showroomId}
          onChange={state.setShowroomId}
          options={state.showrooms.map((s) => ({ value: s.id, label: `${s.name} · ${s.area}` }))}
        />
        <Button
          size="sm"
          variant={state.toReview ? "default" : "outline"}
          aria-pressed={state.toReview}
          onClick={() => state.setToReview(!state.toReview)}
        >
          To review only
        </Button>
      </div>
      <ListState
        {...list}
        empty={list.items.length === 0}
        emptyText={state.toReview ? "No quote is waiting for a review." : "No quotes recorded yet."}
      />
      <ul className="divide-y">
        {list.items.map((quote) => (
          <li key={quote.id} className="space-y-3 px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <QuoteSummary quote={quote} />
              {quote.state !== "withdrawn" && (
                <div className="flex flex-wrap gap-2">
                  {state.canReview && (
                    <Button
                      size="sm"
                      variant={quote.review === null ? "default" : "outline"}
                      onClick={() => state.review(quote.id)}
                    >
                      {quote.review === null ? "Review" : "Review again"}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => onCorrect(quote)}>
                    Correct
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => askWithdraw(quote.id)}>
                    Withdraw
                  </Button>
                </div>
              )}
            </div>
            <QuoteLines quote={quote} />
            {reviewingId === quote.id && (
              // A fresh form for each version: a decision is about what is on screen.
              <QuoteReview key={quote.version} quote={quote} onDone={() => state.review(null)} />
            )}
            {withdrawingId === quote.id && (
              <ReasonPrompt
                question="Buyers stop seeing this quote at once. The showroom’s quote before it, if there is one, applies again."
                confirmLabel="Withdraw quote"
                pending={state.withdrawing}
                onConfirm={(reason) => state.withdraw({ id: quote.id, reason })}
                onCancel={() => askWithdraw(null)}
              />
            )}
          </li>
        ))}
      </ul>
      <LoadMore label="Load older quotes" {...list.more} />
    </SectionCard>
  );
}

function QuoteSummary({ quote }: { quote: QuoteRecord }) {
  const total = quote.charges.reduce((sum, charge) => sum + charge.amountRupees, 0);
  const live = quote.state === "current";
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        {quote.showroomName}
        <VersionBadge state={quote.state} />
        {quote.state !== "withdrawn" && <ReviewBadge review={quote.review} />}
        {live && quote.age === "old" && <Badge variant="warning">Getting old</Badge>}
        {live && quote.age === "hidden" && <Badge variant="danger">Too old, hidden</Badge>}
      </p>
      <p className="text-sm tabular-nums">
        {formatRupees(total)}{" "}
        <span className="text-muted-foreground">
          · {quote.variantName}, for {quotedFor[quote.ownerType]} ·{" "}
          {formatPeriod(quote.validFrom, quote.validUntil)}
        </span>
      </p>
      <p className="text-xs text-muted-foreground">
        {quote.withdrawnReason
          ? `Withdrawn: ${quote.withdrawnReason}`
          : `${sourceLabel[quote.source]}, collected ${formatDay(quote.collectedOn)}`}
        {!quote.withdrawnReason && ` · ${shown(quote)}`}
      </p>
    </div>
  );
}

/** Whether buyers see it, and until when. */
const shown = ({ visibility, shownUntil }: QuoteRecord) =>
  ({
    visible: `Buyers see it until ${formatDay(shownUntil)}`,
    waiting_for_review: `Hidden until reviewed, then shown until ${formatDay(shownUntil)}`,
    rejected: "Hidden: rejected",
    upcoming: `Not started, then shown until ${formatDay(shownUntil)}`,
    expired: "Hidden: it has ended",
    too_old: `Hidden since ${formatDay(shownUntil)}: too old`,
    withdrawn: "Hidden: withdrawn",
  })[visibility];

function ReviewBadge({ review }: { review: ReviewDecision | null }) {
  if (review === null) return <Badge variant="warning">To review</Badge>;
  return review === "approved" ? (
    <Badge variant="success">Approved</Badge>
  ) : (
    <Badge variant="danger">Rejected</Badge>
  );
}

function QuoteLines({ quote }: { quote: QuoteRecord }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-primary">See every line</summary>
      <dl className="mt-2 grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1 tabular-nums">
        {quote.charges.map((charge) => (
          <Line
            key={charge.code}
            label={chargeLabel[charge.code]}
            value={formatRupees(charge.amountRupees)}
          />
        ))}
        {quote.benefits.map((benefit, index) => (
          <Line
            key={`${benefit.kind}-${String(index)}`}
            label={`${benefitLabel[benefit.kind]}: ${benefit.description}`}
            value={formatRupees(benefit.valueRupees)}
          />
        ))}
      </dl>
      {quote.insurance && (
        <p className="mt-2 text-muted-foreground">
          Insurance: {describeInsurance(quote.insurance)}
        </p>
      )}
      {quote.notes && <p className="mt-2 text-muted-foreground">Notes: {quote.notes}</p>}
    </details>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{value}</dd>
    </>
  );
}
