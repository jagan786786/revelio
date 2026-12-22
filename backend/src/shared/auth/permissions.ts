/**
 * ROLE-BASED ACCESS CONTROL: what each role may do.
 *
 * Routes ask for a PERMISSION ("offers:publish"), never a role. Roles are bundles of
 * permissions, so a new role (a dealer, a data-entry analyst) is one line here and no route
 * changes. A caller's role comes from Clerk publicMetadata, which only the server can set.
 */
import type { Role } from "./token-verifier.js";

export const PERMISSIONS = [
  "account:read-own", // GET /v1/me, GET /v1/me/data (export)
  "account:delete-own", // DELETE /v1/me (soft delete)/data
  "enquiries:create", // POST /v1/enquiries
  "enquiries:read-own", // GET /v1/enquiries
  "price-checks:own", // GET/PUT/DELETE /v1/price-checks
  "notifications:own", // /v1/notifications, /v1/me/notification-preferences
  "prices:publish", // POST /v1/admin/ex-showroom-prices
  "offers:publish", // POST /v1/admin/showroom-offers
  "catalogue:manage", // /v1/admin/showrooms, /v1/admin/variants
  "enquiries:manage", // /v1/admin/enquiries
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const BUYER: readonly Permission[] = Object.freeze([
  "account:read-own",
  "account:delete-own",
  "enquiries:create",
  "enquiries:read-own",
  "price-checks:own",
  "notifications:own",
] as const);

/**
 * Frozen all the way down (the record AND each role's list): authorization reads it on every
 * request, so nothing may change it at runtime.
 */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = Object.freeze({
  user: BUYER,
  admin: Object.freeze([
    ...BUYER,
    "prices:publish",
    "offers:publish",
    "catalogue:manage",
    "enquiries:manage",
  ] as const),
});

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
