"use client";

import { useQuery } from "@tanstack/react-query";
import { parseAsInteger, useQueryState } from "nuqs";

import { usePurchase, usePurchaseParams } from "@/features/purchase";
import { budgetQuery, isLiveApi, type Purchase } from "@/services/fairquote";

const MOST = 10_00_00_000;

/** Which cars an on-road budget buys here. Budget and purchase are in the address. */
export function useBudgetPage() {
  const live = isLiveApi();
  const current = usePurchase();
  const { fromAddress, setPurchase } = usePurchaseParams();
  const { pincode, ownerType, payment } = { ...current, ...fromAddress };
  const purchase: Purchase = { pincode, ownerType, payment };
  const [budget, setBudget] = useQueryState("budget", parseAsInteger);
  const usable = budget !== null && budget > 0 && budget <= MOST;
  const { data, error, refetch, isPlaceholderData } = useQuery({
    ...budgetQuery(budget ?? 0, purchase),
    enabled: live && usable,
  });
  return {
    live,
    budget,
    purchase,
    onBudget: (next: number) => void setBudget(next),
    onPurchase: (next: Partial<Purchase>) => setPurchase(next),
    /** False until there is a budget we can look for. */
    usable,
    found: usable && !error ? (data ?? null) : null,
    error: usable ? error : null,
    onRetry: () => void refetch(),
    /** What is shown is for the question before this one. */
    updating: isPlaceholderData,
  };
}
