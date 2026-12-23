"use client";

import { useQuery } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import { useState } from "react";

import { useAdminMutation, usePagedList } from "@/features/admin-shell";
import {
  adminKeys,
  adminQuotesQuery,
  adminShowroomsQuery,
  adminTools,
  isLiveApi,
} from "@/services/fairquote";

/** The quote list (its showroom filter lives in the URL) and withdrawing one. */
export function useQuoteHistory() {
  const live = isLiveApi();
  const [showroomId, setShowroomId] = useQueryState("showroom");
  const [withdrawingId, setWithdrawingId] = useState<number | null>(null);
  const showrooms = useQuery({ ...adminShowroomsQuery(), enabled: live });
  const list = usePagedList({ ...adminQuotesQuery(showroomId), enabled: live });

  const withdraw = useAdminMutation(
    ({ id, reason }: { id: number; reason: string }) => adminTools().withdrawQuote(id, reason),
    {
      success: ({ reopenedId }) =>
        reopenedId === null
          ? "Quote withdrawn. This showroom has no quote for that car now."
          : "Quote withdrawn. The one before it applies again.",
      changes: [adminKeys.quotes],
      onSuccess: () => setWithdrawingId(null),
    },
  );

  return {
    list,
    showrooms: showrooms.data ?? [],
    showroomId,
    setShowroomId: (id: string | null) => void setShowroomId(id),
    withdrawingId,
    askWithdraw: setWithdrawingId,
    withdraw: withdraw.mutate,
    withdrawing: withdraw.isPending,
  };
}
