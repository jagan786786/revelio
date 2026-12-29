import { FairQuoteApiError } from "../http/request";
import { fairquoteKeys } from "../query-keys";
import { getApiMe } from "./account.service";
import { queryOptions } from "@tanstack/react-query";

/** The API knows this session, or the lack of one, and says no. */
export const isRefusal = (error: unknown) =>
  error instanceof FairQuoteApiError && (error.status === 401 || error.status === 403);

/**
 * Who the API thinks we are: proves the session works end to end. Keyed by the session, so it
 * never shows another session's answer. Every part of a page that needs a permission reads this, so
 * for half a minute they share one answer. After that it is asked again when a part appears or the
 * person comes back to the tab, and useKeepPermissionsFresh() asks every minute. A refusal is an answer; a request that got lost is sent
 * twice more.
 */
export const apiMeQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.me(sessionId),
    queryFn: getApiMe,
    retry: (failures, error) => failures < 2 && !isRefusal(error),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
