/**
 * ROLE-BASED ACCESS CONTROL: what each role may do.
 *
 * Routes ask for a PERMISSION ("offers:publish"), never a role. Roles are bundles of
 * permissions, so a new role (a dealer, a data-entry analyst) is one line here and no route
 * changes. A caller's role comes from Clerk publicMetadata, which only the server can set.
 */
import type { Role } from "./token-verifier.js";

export const PERMISSIONS = [
  "account:read-own", // GET /v1/me
  "enquiries:create", // POST /v1/enquiries
  "enquiries:read-own", // GET /v1/enquiries
  "prices:publish", // POST /v1/admin/ex-showroom-prices
  "offers:publish", // POST /v1/admin/showroom-offers
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const BUYER: readonly Permission[] = Object.freeze([
  "account:read-own",
  "enquiries:create",
  "enquiries:read-own",
] as const);

/**
 * Frozen all the way down (the record AND each role's list): authorization reads it on every
 * request, so nothing may change it at runtime.
 */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = Object.freeze({
  user: BUYER,
  admin: Object.freeze([...BUYER, "prices:publish", "offers:publish"] as const),
});

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
