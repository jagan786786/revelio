"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useAdminMutation } from "@/features/admin-shell";
import { adminKeys, adminTools, areasQuery, rulesQuery } from "@/services/fairquote";

/** The rules in force now or later, which one is being changed, and undoing. */
export function useRules() {
  const rules = useQuery(rulesQuery());
  const areas = useQuery(areasQuery());
  const [adding, setAdding] = useState(false);
  const [changingId, setChangingId] = useState<number | null>(null);
  const changes = [adminKeys.rules];
  const undoRule = useAdminMutation((id: number) => adminTools().undoRule(id), {
    success: ({ reopenedId }) =>
      reopenedId === null ? "Rule removed." : "Undone. The rule before it applies again.",
    changes,
  });
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const review = useAdminMutation(
    ({ id, issuingAuthority }: { id: number; issuingAuthority: string }) =>
      adminTools().reviewRule(id, issuingAuthority),
    {
      success: () => "Recorded that you compared this rule with its source.",
      changes,
      onSuccess: () => setReviewingId(null),
    },
  );
  const undoInsurance = useAdminMutation((id: number) => adminTools().undoInsurance(id), {
    success: () => "Undone. The range before it applies again.",
    changes,
  });
  return {
    rules: rules.data?.rules ?? [],
    insurance: rules.data?.insurance ?? [],
    loading: rules.isPending,
    failed: rules.isError,
    states: areas.data?.states ?? [],
    adding,
    setAdding,
    changingId,
    change: setChangingId,
    reviewingId,
    startReview: setReviewingId,
    review: review.mutate,
    reviewing: review.isPending,
    undoRule: undoRule.mutate,
    undoInsurance: undoInsurance.mutate,
    undoing: undoRule.isPending || undoInsurance.isPending,
  };
}
