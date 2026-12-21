"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";

import { DEMO_ROLE_PERMISSIONS, type Permission } from "@/lib/permissions";
import { roleFromClaims } from "@/lib/roles";
import { apiMeQuery, isLiveApi } from "@/services/fairquote";

export type Permissions = {
  /** False until we know; render nothing permission-dependent until then. */
  isLoaded: boolean;
  permissions: readonly Permission[];
  can: (permission: Permission) => boolean;
};

const NONE: readonly Permission[] = [];

/**
 * What the signed-in person may do, for deciding what to SHOW. It never grants anything: the
 * API checks the token on every request.
 *
 * With a live API the list comes from GET /v1/me, i.e. from the same table the API enforces
 * for this very token, so a button is shown exactly when the API would accept the request.
 * If the API can't be reached the list is empty (fail closed). In demo mode (no API) it
 * comes from the role in the session token's claims.
 */
export function usePermissions(): Permissions {
  const live = isLiveApi();
  const { isLoaded: authLoaded, sessionId, sessionClaims } = useAuth();
  const me = useQuery({ ...apiMeQuery(sessionId), enabled: live && Boolean(sessionId) });

  const permissions = useMemo<readonly Permission[]>(() => {
    if (!sessionId) return NONE;
    if (live) return me.data?.permissions ?? NONE;
    return DEMO_ROLE_PERMISSIONS[roleFromClaims(sessionClaims)];
  }, [live, me.data, sessionClaims, sessionId]);

  const can = useCallback(
    (permission: Permission) => permissions.includes(permission),
    [permissions],
  );
  const isLoaded = authLoaded && (!live || !sessionId || !me.isPending);

  return { isLoaded, permissions, can };
}
