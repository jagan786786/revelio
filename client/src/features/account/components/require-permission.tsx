"use client";

import type { ReactNode } from "react";

import type { Permission } from "@/lib/permissions";
import { usePermissions } from "../hooks/use-permissions";

/**
 * Renders its children only when this session holds `permission` (see usePermissions), and
 * `fallback` otherwise. `loading` keeps its place until we know, and `failed` stands there when we couldn't
 * ask (without it, `fallback`). For the UI only: the API is the security boundary.
 */
export function RequirePermission({
  permission,
  fallback = null,
  loading = null,
  failed,
  children,
}: {
  permission: Permission;
  fallback?: ReactNode;
  loading?: ReactNode;
  failed?: (retry: () => void) => ReactNode;
  children: ReactNode;
}) {
  const { isLoaded, can, failed: notAsked, retry } = usePermissions();
  if (!isLoaded) return <>{loading}</>;
  if (notAsked && failed) return <>{failed(retry)}</>;
  return <>{can(permission) ? children : fallback}</>;
}
