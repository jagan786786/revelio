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
  "saved-quotes:own", // /v1/saved-quotes, POST /v1/quote-comparisons
  "price-reports:own", // POST/GET /v1/price-reports
  "purchase-reports:own", // /v1/purchase-reports: what I paid, given with consent
  "wishlist:own", // /v1/wishlist
  "notifications:own", // /v1/notifications, /v1/me/notification-preferences
  "quote-requests:own", // /v1/quote-requests: private offers from several showrooms
  "test-drives:own", // /v1/test-drives, GET /v1/test-drive-slots
  // Dealers. Everybody signed in may ASK; whether they work at the branch, and as what, is in the
  // database (shared/database/branch-access.ts), so it can be taken away in the middle of a session.
  "dealers:apply", // POST /v1/dealer-applications
  "dealer:work", // /v1/dealer: where I work, joining, the branch's report
  "dealer:team", // /v1/dealer/branches: link showrooms, invite and remove people, assign work
  "inventory:write", // /v1/dealer/branches/:branchId/inventory
  "quote-requests:respond", // /v1/dealer/…/requests
  "leads:handle", // /v1/dealer/…/leads: enquiries to my branch
  "test-drives:manage", // /v1/dealer/…: demo cars, slots, appointments
  "prices:publish", // POST /v1/admin/ex-showroom-prices
  "offers:publish", // POST /v1/admin/showroom-offers
  "offers:review", // /v1/admin/showroom-offers/:offerId/reviews: approve, and see the evidence
  "catalogue:manage", // /v1/admin/showrooms, /v1/admin/variants
  "showroom-contacts:confirm", // /v1/admin/showrooms/:showroomId/{email,whatsapp}-check: who gets buyers' numbers
  "enquiries:manage", // /v1/admin/enquiries
  "dealers:verify", // /v1/admin/dealer-applications, /v1/admin/dealer-branches: with their evidence
  "price-reports:manage", // /v1/admin/price-reports: which amounts are wrong, never who said so
  "purchase-reports:review", // /v1/admin/purchase-reports: with buyers' evidence
  "market:review", // /v1/admin/market/reviews: prices far from the others
  "rules:manage", // /v1/admin/tax-rules, /v1/admin/insurance-bands
  "team:manage", // /v1/admin/team
  "overview:read", // GET /v1/admin/overview
  "activity:read", // GET /v1/admin/activity
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const BUYER: readonly Permission[] = Object.freeze([
  "account:read-own",
  "account:delete-own",
  "enquiries:create",
  "enquiries:read-own",
  "price-checks:own",
  "saved-quotes:own",
  "price-reports:own",
  "purchase-reports:own",
  "wishlist:own",
  "notifications:own",
  "quote-requests:own",
  "test-drives:own",
  "dealers:apply",
  "dealer:work",
  "dealer:team",
  "inventory:write",
  "quote-requests:respond",
  "leads:handle",
  "test-drives:manage",
] as const);

/**
 * Frozen all the way down (the record AND each role's list): authorization reads it on every
 * request, so nothing may change it at runtime.
 */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = Object.freeze({
  user: BUYER,
  /** Data entry: prices, quotes, showrooms, cars and areas. No buyer details. */
  editor: Object.freeze([
    ...BUYER,
    "prices:publish",
    "offers:publish",
    "catalogue:manage",
    "price-reports:manage",
    "overview:read",
  ] as const),
  /** Handles enquiries, so sees buyers' contact details. Changes no prices. */
  support: Object.freeze([...BUYER, "enquiries:manage", "overview:read"] as const),
  admin: Object.freeze([
    ...BUYER,
    "prices:publish",
    "offers:publish",
    "offers:review",
    "catalogue:manage",
    "showroom-contacts:confirm",
    "enquiries:manage",
    "dealers:verify",
    "price-reports:manage",
    "purchase-reports:review",
    "market:review",
    "rules:manage",
    "team:manage",
    "overview:read",
    "activity:read",
  ] as const),
});

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
