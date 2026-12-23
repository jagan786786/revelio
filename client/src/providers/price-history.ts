"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import {
  clearPriceChecks,
  fairquoteKeys,
  isLiveApi,
  priceChecksQuery,
  savePriceCheck,
  type FairPrice,
  type SavedPriceCheck,
} from "@/services/fairquote";
import { useWorkspace, workspaceActions, workspaceSnapshot } from "./workspace-store";

/**
 * The buyer's price-check history, from one place whatever the mode:
 * - live API: saved on the server, so it follows them to any device;
 * - demo: kept in this browser for the signed-in user (see workspace-store).
 * Screens read `history` and call `clear`; they never care which it is.
 */
export function usePriceHistory(): {
  history: SavedPriceCheck[];
  loading: boolean;
  clear: () => Promise<void>;
} {
  const live = isLiveApi();
  const { sessionId } = useAuth();
  const workspace = useWorkspace();
  const queryClient = useQueryClient();
  const server = useQuery({ ...priceChecksQuery(sessionId), enabled: live && Boolean(sessionId) });

  const clear = useCallback(async () => {
    if (live) {
      await clearPriceChecks();
      await queryClient.invalidateQueries({ queryKey: fairquoteKeys.priceChecks(sessionId) });
    }
    workspaceActions.clear();
  }, [live, queryClient, sessionId]);

  return {
    history: live ? (server.data ?? []) : workspace.history,
    loading: live && server.isPending,
    clear,
  };
}

/**
 * The buyer's newest check. A check just made is in this browser a moment before the server's
 * list has it, so the newer of the two is the one on their mind.
 */
export function useLatestCheck(): SavedPriceCheck | undefined {
  const { history } = usePriceHistory();
  const here = useWorkspace().history[0];
  const saved = history[0];
  if (!here || !saved) return saved ?? here;
  return Date.parse(here.checkedAt) > Date.parse(saved.checkedAt) ? here : saved;
}

/**
 * Records a check: on screen straight away (and as the current selection), and on the
 * server when live. Saving is idempotent, so the retries can't duplicate it.
 */
export function useRecordPriceCheck(): (price: FairPrice) => void {
  const live = isLiveApi();
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: savePriceCheck,
    retry: 2,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: fairquoteKeys.priceChecks(sessionId) }),
  });

  return useCallback(
    (price: FairPrice) => {
      workspaceActions.recordPriceCheck(price);
      const record = workspaceSnapshot().history[0];
      if (live && sessionId && record) save.mutate(record);
    },
    [live, sessionId, save],
  );
}
