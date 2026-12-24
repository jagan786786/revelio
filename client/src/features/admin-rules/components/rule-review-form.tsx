"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TaxRule } from "@/services/fairquote";

/** The admin has the authority's own text in front of them and says the rule matches it. */
export function RuleReviewForm({
  rule,
  saving,
  onReview,
  onCancel,
}: {
  rule: TaxRule;
  saving: boolean;
  onReview: (issuingAuthority: string) => void;
  onCancel: () => void;
}) {
  const [authority, setAuthority] = useState(rule.issuingAuthority ?? "");
  const id = useId();
  const ready = authority.trim().length >= 3;
  return (
    <form
      className="space-y-3 rounded-lg border bg-muted/30 p-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onReview(authority.trim());
      }}
    >
      <p>
        Open {rule.sourceReference} and compare the rate, the price limits, who it is for and the
        dates. Confirm only if all of them match.
      </p>
      <div className="space-y-1.5">
        <label htmlFor={id} className="font-medium">
          Issued by
        </label>
        <Input
          id={id}
          value={authority}
          maxLength={200}
          placeholder="Transport Department, Government of Telangana"
          onChange={(event) => setAuthority(event.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!ready || saving}>
          {saving ? "Saving…" : "It matches"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
