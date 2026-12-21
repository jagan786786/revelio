"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";

import { isLiveApi, myEnquiriesQuery } from "@/services/fairquote";

/** The signed-in buyer's enquiries (only theirs: the API filters by the token's user). */
export function useMyEnquiries() {
  const live = isLiveApi();
  const { sessionId } = useAuth();
  const query = useQuery({ ...myEnquiriesQuery(sessionId), enabled: live && Boolean(sessionId) });
  return {
    live,
    enquiries: query.data ?? [],
    loading: live && query.isPending,
    failed: query.isError,
    retry: () => void query.refetch(),
  };
}
