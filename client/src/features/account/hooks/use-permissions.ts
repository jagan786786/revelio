"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { DEMO_ROLE_PERMISSIONS, type Permission } from "@/lib/permissions";
import { roleFromClaims } from "@/lib/roles";
import { apiMeQuery, FairQuoteApiError, isLiveApi } from "@/services/fairquote";

export type Permissions = {
  /** False until we know; render nothing permission-dependent until then. */
  isLoaded: boolean;
  permissions: readonly Permission[];
  can: (permission: Permission) => boolean;
};

const NONE: readonly Permission[] = [];
const REFRESH_MS = 60_000;

const isRefusal = (error: unknown) =>
  error instanceof FairQuoteApiError && (error.status === 401 || error.status === 403);

/**
 * What the signed-in person may do, for deciding what to SHOW. It never grants anything: the
 * API checks the token on every request.
 *
 * With a live API the list comes from GET /v1/me, i.e. from the same table the API enforces
 * for this very token, so a button is shown exactly when the API would accept the request.
 * Until the API has answered, the list is empty (fail closed). When a later refresh is refused, it
 * is empty again. When a refresh only didn't get through, the last answer stays: a moment without
 * network must not take away a form somebody is filling in, and the API decides anyway. In demo mode
 * (no API) it comes from the role in the session token's claims.
 */
export function usePermissions(): Permissions {
  const live = isLiveApi();
  const { isLoaded: authLoaded, sessionId, sessionClaims } = useAuth();
  const me = useQuery({ ...apiMeQuery(sessionId), enabled: live && Boolean(sessionId) });

  const permissions = useMemo<readonly Permission[]>(() => {
    if (!sessionId) return NONE;
    if (live) return isRefusal(me.error) ? NONE : (me.data?.permissions ?? NONE);
    return DEMO_ROLE_PERMISSIONS[roleFromClaims(sessionClaims)];
  }, [live, me.data, me.error, sessionClaims, sessionId]);

  const can = useCallback(
    (permission: Permission) => permissions.includes(permission),
    [permissions],
  );
  const isLoaded = authLoaded && (!live || !sessionId || !me.isPending);

  return { isLoaded, permissions, can };
}

/**
 * Asks again every minute while the tab is in view, so that a role given or taken away shows on a page
 * that stays open. For the app's frame, once: every user of a timer would have its own.
 */
export function useKeepPermissionsFresh(): void {
  const { sessionId } = useAuth();
  useQuery({
    ...apiMeQuery(sessionId),
    enabled: isLiveApi() && Boolean(sessionId),
    refetchInterval: REFRESH_MS,
  });
}
