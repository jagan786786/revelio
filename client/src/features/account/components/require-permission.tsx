"use client";

import type { ReactNode } from "react";

import type { Permission } from "@/lib/permissions";
import { usePermissions } from "../hooks/use-permissions";

/**
 * Renders its children only when this session holds `permission` (see usePermissions), and
 * `fallback` otherwise. `loading` keeps its place until we know. For the UI only: the API is the security boundary.
 */
export function RequirePermission({
  permission,
  fallback = null,
  loading = null,
  children,
}: {
  permission: Permission;
  fallback?: ReactNode;
  loading?: ReactNode;
  children: ReactNode;
}) {
  const { isLoaded, can } = usePermissions();
  if (!isLoaded) return <>{loading}</>;
  return <>{can(permission) ? children : fallback}</>;
}
