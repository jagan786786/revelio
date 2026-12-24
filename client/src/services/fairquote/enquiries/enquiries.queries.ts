import { fairquoteKeys } from "../query-keys";
import { listMyEnquiries } from "./enquiries.service";
import { queryOptions } from "@tanstack/react-query";

/** The signed-in buyer's enquiries. Private: keyed by session, re-checked on every visit. */
export const myEnquiriesQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.myEnquiries(sessionId),
    queryFn: listMyEnquiries,
    staleTime: 0,
  });
