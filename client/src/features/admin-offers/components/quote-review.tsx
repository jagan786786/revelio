"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoment } from "@/lib/dates";
import type { QuoteRecord } from "@/services/fairquote";
import { useQuoteReview } from "../hooks/use-quote-review";

/**
 * For reviewers: what was decided about a quote and on what evidence, and a new decision. Buyers
 * and those who only enter quotes never see the evidence.
 */
export function QuoteReview({ quote, onDone }: { quote: QuoteRecord; onDone: () => void }) {
  const { reviews, loading, failed, decide, saving } = useQuoteReview(quote, onDone);
  const [evidence, setEvidence] = useState("");
  const [reason, setReason] = useState("");
  const id = useId();
  const evidenceRef = evidence.trim();
  const why = reason.trim();
  return (
    <div className="space-y-4 rounded-lg border bg-muted/30 p-4 text-sm">
      {loading && <p className="text-muted-foreground">Loading earlier decisions…</p>}
      {failed && (
        <p role="alert" className="text-destructive">
          Earlier decisions didn’t load. Reload the page.
        </p>
      )}
      {reviews.length > 0 && (
        <ul aria-label="Earlier decisions" className="space-y-2">
          {reviews.map((review) => (
            <li key={review.id}>
              <span className="font-medium">
                {review.decision === "approved" ? "Approved" : "Rejected"}
              </span>{" "}
              {formatMoment(review.reviewedAt)} by {review.reviewerId}
              {review.offerId !== quote.id && " (the version this one corrects)"}
              {review.reason && <span className="block">{review.reason}</span>}
              {review.evidenceRef && (
                <span className="block break-all text-muted-foreground">
                  Evidence: {review.evidenceRef}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (evidenceRef.length >= 3) {
            decide({ decision: "approved", evidenceRef, reason: why || null });
          }
        }}
      >
        <p>
          Compare every line, the car, the showroom and the date with the paper itself. Once you
          approve it, buyers see it, and those who priced this car nearby are told. A quote you
          entered yourself has to be approved by somebody else.
        </p>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-evidence`} className="font-medium">
            Where the evidence is kept
          </label>
          <Input
            id={`${id}-evidence`}
            value={evidence}
            maxLength={500}
            placeholder="A link to the scan, or its file number"
            onChange={(event) => setEvidence(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-reason`} className="font-medium">
            Reason (needed to reject)
          </label>
          <Input
            id={`${id}-reason`}
            value={reason}
            maxLength={300}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={saving || evidenceRef.length < 3}>
            {saving ? "Saving…" : "Approve"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={saving || why.length < 3}
            onClick={() =>
              decide({ decision: "rejected", evidenceRef: evidenceRef || null, reason: why })
            }
          >
            Reject
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
