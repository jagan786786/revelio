"use client";

import { TriangleAlert } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useState } from "react";

import { FilterSelect } from "@/components/shared/filter-select";
import { LoadMore } from "@/components/shared/load-more";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListState, useAdminMutation, usePagedList } from "@/features/admin-shell";
import { formatDay } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { boughtAs } from "@/lib/owner-type";
import {
  adminKeys,
  fairquoteKeys,
  market,
  MARKET_REVIEW_STATUSES,
  marketReviewsQuery,
  type MarketDecision,
  type MarketReview,
  type MarketReviewStatus,
} from "@/services/fairquote";

const statusBadge = {
  open: { label: "To review", variant: "warning" },
  kept: { label: "Counts", variant: "success" },
  excluded: { label: "Left out", variant: "muted" },
} as const satisfies Record<MarketReviewStatus, { label: string; variant: string }>;

export function MarketReviews() {
  const [status, setStatus] = useQueryState("status", parseAsStringLiteral(MARKET_REVIEW_STATUSES));
  const list = usePagedList(marketReviewsQuery(status));
  return (
    <SectionCard icon={TriangleAlert} title="Prices to look at" bodyClassName="p-0 sm:p-0">
      <div className="border-b px-5 py-3 sm:px-6">
        <FilterSelect
          label="Status"
          allLabel="All of them"
          value={status}
          onChange={(next) =>
            void setStatus(MARKET_REVIEW_STATUSES.find((one) => one === next) ?? null)
          }
          options={MARKET_REVIEW_STATUSES.map((value) => ({
            value,
            label: statusBadge[value].label,
          }))}
        />
      </div>
      <ListState {...list} empty={list.items.length === 0} emptyText="No unusual prices." />
      <ul className="divide-y">
        {list.items.map((review) => (
          <ReviewItem key={review.id} review={review} />
        ))}
      </ul>
      <LoadMore label="Load older ones" {...list.more} />
    </SectionCard>
  );
}

function ReviewItem({ review }: { review: MarketReview }) {
  const { label, variant } = statusBadge[review.status];
  const { deviationPercent: off } = review;
  const paid = review.sourceType === "purchase_report";
  return (
    <li className="space-y-2 px-5 py-4 text-sm sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-bold">{review.showroomName}</h3>
        <Badge variant={variant}>{label}</Badge>
        <span className="text-xs text-muted-foreground">
          {paid ? "Paid price" : `Quote #${review.sourceId}`}, {formatDay(review.observedOn)}
        </span>
      </div>
      <p>
        {review.variantName}, {boughtAs[review.ownerType]}, {review.payment}, {review.cityName}
      </p>
      <p>
        <strong>{formatRupees(review.value)}</strong> is {Math.abs(off)}%{" "}
        {off < 0 ? "below" : "above"} the usual {formatRupees(review.baseline)} (the middle of{" "}
        {review.baselineCount} other prices).
      </p>
      {review.reason && <p className="rounded-lg bg-muted/60 p-3">{review.reason}</p>}
      <DecisionForm key={review.version} review={review} />
    </li>
  );
}

function DecisionForm({ review }: { review: MarketReview }) {
  const [reason, setReason] = useState("");
  const decide = useAdminMutation(
    (decision: MarketDecision["decision"]) =>
      market().decideMarketReview(review.id, {
        decision,
        expectedVersion: review.version,
        reason: reason.trim(),
      }),
    {
      success: (_, decision) =>
        decision === "keep" ? "It counts in the figures" : "Left out of the figures",
      changes: [adminKeys.marketReviews, fairquoteKeys.market()],
    },
  );
  const blocked = decide.isPending || reason.trim().length < 3;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        aria-label={`Reason for ${review.showroomName}, ${review.variantName}`}
        placeholder="Why? Checked against the proforma, for example"
        maxLength={300}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        className="min-w-60 flex-1"
      />
      {review.status !== "kept" && (
        <Button size="sm" disabled={blocked} onClick={() => decide.mutate("keep")}>
          It is right
        </Button>
      )}
      {review.status !== "excluded" && (
        <Button
          size="sm"
          variant="outline"
          disabled={blocked}
          onClick={() => decide.mutate("exclude")}
        >
          Leave it out
        </Button>
      )}
    </div>
  );
}
