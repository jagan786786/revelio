import { fairquoteKeys } from "../query-keys";
import { getApiMe } from "./account.service";
import { queryOptions } from "@tanstack/react-query";

/**
 * Who the API thinks we are: proves the session works end to end. Keyed by the session, so it
 * never shows another session's answer. Asked again after half a minute at most: every part of a
 * page that needs a permission reads this, and must not ask for it each time one appears. A role
 * taken away in between is refused by the API all the same. Never retried.
 */
export const apiMeQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.me(sessionId),
    queryFn: getApiMe,
    retry: false,
    staleTime: 30_000,
  });
