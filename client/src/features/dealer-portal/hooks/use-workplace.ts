"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { parseAsString, useQueryState } from "nuqs";

import { dealerWorkspaceQuery, isLiveApi } from "@/services/fairquote";

/** Where this person works and the branch they are looking at (?branch=…, or their first). */
export function useWorkplace() {
  const { sessionId } = useAuth();
  const [branchId, setBranch] = useQueryState("branch", parseAsString);
  const workspace = useQuery({
    ...dealerWorkspaceQuery(sessionId),
    enabled: isLiveApi() && Boolean(sessionId),
  });
  const workplaces = workspace.data?.workplaces ?? [];
  return {
    sessionId,
    workspace,
    workplaces,
    /** Never another one than asked for: a link to a branch they left says so. */
    workplace: branchId ? workplaces.find((w) => w.branchId === branchId) : workplaces[0],
    setBranch: (id: string) => void setBranch(id),
  };
}
