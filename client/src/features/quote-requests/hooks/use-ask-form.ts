"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { usePurchase, usePurchaseParams } from "@/features/purchase";
import { eligibleBranchesQuery } from "@/services/fairquote";
import { deadlineIn, type DEADLINES } from "../lib/state";
import { useAskShowrooms } from "./use-quote-requests";

/** As many as the API takes. */
export const MAX_SHOWROOMS = 5;
type Hours = (typeof DEADLINES)[number]["value"];

/** State for <AskFormView>: the purchase, the showrooms that can be asked, and sending it. */
export function useAskForm(onAsked: (id: string) => void) {
  const { sessionId } = useAuth();
  const usual = usePurchase();
  const { fromAddress, setPurchase } = usePurchaseParams();
  const purchase = { ...usual, ...fromAddress };
  const [hasExchange, setHasExchange] = useState(false);
  const [hours, setHours] = useState<Hours>("48");
  const [picked, setPicked] = useState<string[]>([]);
  const [deadline, setDeadline] = useState<{ hours: Hours; at: string } | null>(null);
  const branches = useQuery({
    ...eligibleBranchesQuery(sessionId, purchase),
    enabled: Boolean(sessionId),
  });
  // Another car or place: what was ticked there doesn't count here.
  const branchIds = picked.filter((id) => branches.data?.some((one) => one.branchId === id));
  const ask = useAskShowrooms((request) => onAsked(request.id));

  return {
    ...{ purchase, setPurchase, hasExchange, setHasExchange, hours, setHours, branchIds },
    showrooms: {
      found: branches.data,
      loading: branches.isPending,
      error: branches.error?.message ?? null,
    },
    pick: (id: string, on: boolean) =>
      setPicked(on ? [...branchIds, id] : branchIds.filter((one) => one !== id)),
    sending: ask.isPending,
    send: () => {
      // A retry of the same request keeps its deadline, so that it stays the same request.
      const at = ask.isError && deadline?.hours === hours ? deadline.at : deadlineIn(hours);
      setDeadline({ hours, at });
      ask.mutate({ ...purchase, hasExchange, branchIds, deadline: at });
    },
  };
}
export type AskFormState = ReturnType<typeof useAskForm>;
