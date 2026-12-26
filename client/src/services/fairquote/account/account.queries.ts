import { fairquoteKeys } from "../query-keys";
import { getApiMe } from "./account.service";
import { queryOptions } from "@tanstack/react-query";

/**
 * Who the API thinks we are: proves the session works end to end. Keyed by the session, so it
 * never shows another session's answer. Every part of a page that needs a permission reads this, so
 * for half a minute they share one answer. After that it is asked again when a part appears or the
 * person comes back to the tab, and useKeepPermissionsFresh() asks every minute. Never retried.
 */
export const apiMeQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.me(sessionId),
    queryFn: getApiMe,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
