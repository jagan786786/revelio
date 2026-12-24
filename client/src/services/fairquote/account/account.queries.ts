import { fairquoteKeys } from "../query-keys";
import { getApiMe } from "./account.service";
import { queryOptions } from "@tanstack/react-query";

/**
 * Who the API thinks we are: proves the session works end to end. Keyed by the session and
 * always re-checked (staleTime 0), so it never shows another session's answer. Never retried.
 */
export const apiMeQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.me(sessionId),
    queryFn: getApiMe,
    retry: false,
    staleTime: 0,
  });
