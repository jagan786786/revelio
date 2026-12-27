"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";

import { myEnquiriesQuery } from "@/services/fairquote";

/** The signed-in buyer's enquiries (only theirs: the API filters by the token's user). */
export function useMyEnquiries() {
  const { sessionId } = useAuth();
  const query = useQuery({ ...myEnquiriesQuery(sessionId), enabled: Boolean(sessionId) });
  return {
    enquiries: query.data ?? [],
    loading: query.isPending,
    failed: query.isError,
    retry: () => void query.refetch(),
  };
}
