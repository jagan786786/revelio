"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { type Permission } from "@/lib/permissions";
import { apiMeQuery, isRefusal } from "@/services/fairquote";

export type Permissions = {
  /** False until we know; render nothing permission-dependent until then. */
  isLoaded: boolean;
  permissions: readonly Permission[];
  can: (permission: Permission) => boolean;
  /** We couldn't ask: an empty list then doesn't mean "no". */
  failed: boolean;
  retry: () => void;
};

const NONE: readonly Permission[] = [];
const REFRESH_MS = 60_000;

/**
 * What the signed-in person may do, for deciding what to SHOW. It never grants anything: the
 * API checks the token on every request.
 *
 * The list comes from GET /v1/me, i.e. from the same table the API enforces
 * for this very token, so a button is shown exactly when the API would accept the request.
 * Until the API has answered, the list is empty (fail closed). When a later refresh is refused, it
 * is empty again. When a refresh only didn't get through, the last answer stays: a moment without
 * network must not take away a form somebody is filling in, and the API decides anyway.
 */
export function usePermissions(): Permissions {
  const { isLoaded: authLoaded, sessionId } = useAuth();
  const me = useQuery({ ...apiMeQuery(sessionId), enabled: Boolean(sessionId) });

  const permissions = useMemo<readonly Permission[]>(() => {
    if (!sessionId) return NONE;
    return isRefusal(me.error) ? NONE : (me.data?.permissions ?? NONE);
  }, [me.data, me.error, sessionId]);

  const can = useCallback(
    (permission: Permission) => permissions.includes(permission),
    [permissions],
  );
  const isLoaded = authLoaded && (!sessionId || !me.isPending);

  const failed = Boolean(sessionId) && me.isError && !me.data && !isRefusal(me.error);

  return { isLoaded, permissions, can, failed, retry: () => void me.refetch() };
}

/**
 * Asks again every minute while the tab is in view, so that a role given or taken away shows on a page
 * that stays open. For the app's frame, once: every user of a timer would have its own.
 */
export function useKeepPermissionsFresh(): void {
  const { sessionId } = useAuth();
  useQuery({
    ...apiMeQuery(sessionId),
    enabled: Boolean(sessionId),
    refetchInterval: REFRESH_MS,
  });
}
