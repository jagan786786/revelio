"use client";

import type { ReactNode } from "react";

import type { Permission } from "@/lib/permissions";
import { usePermissions } from "../hooks/use-permissions";

/**
 * Renders its children only when this session holds `permission` (see usePermissions), and
 * `fallback` otherwise. For the UI only: the API is the security boundary.
 */
export function RequirePermission({
  permission,
  fallback = null,
  children,
}: {
  permission: Permission;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { isLoaded, can } = usePermissions();
  if (!isLoaded) return null;
  return <>{can(permission) ? children : fallback}</>;
}
