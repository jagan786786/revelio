import type { Role } from "./roles";

/**
 * What a signed-in person may do. The names match the API's (backend
 * shared/auth/permissions.ts), and with a live API the app takes the list straight from
 * GET /v1/me, so the screens offer exactly what the API will accept.
 */
export type Permission =
  | "account:read-own"
  | "account:delete-own"
  | "enquiries:create"
  | "enquiries:read-own"
  | "price-checks:own"
  | "saved-quotes:own"
  | "price-reports:own"
  | "purchase-reports:own"
  | "wishlist:own"
  | "notifications:own"
  | "quote-requests:own"
  | "test-drives:own"
  | "dealers:apply"
  | "dealer:work"
  | "dealer:team"
  | "inventory:write"
  | "quote-requests:respond"
  | "leads:handle"
  | "test-drives:manage"
  | "prices:publish"
  | "offers:publish"
  | "offers:review"
  | "catalogue:manage"
  | "showroom-contacts:confirm"
  | "enquiries:manage"
  | "dealers:verify"
  | "price-reports:manage"
  | "purchase-reports:review"
  | "market:review"
  | "rules:manage"
  | "team:manage"
  | "overview:read"
  | "activity:read";

const BUYER: readonly Permission[] = [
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
];

/**
 * Demo mode only (no API to ask): the same table the API uses. With a live API this is never
 * read, so it can't drift into a mismatch with what the server enforces.
 */
export const DEMO_ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = Object.freeze({
  user: Object.freeze([...BUYER]),
  editor: Object.freeze([
    ...BUYER,
    "prices:publish",
    "offers:publish",
    "catalogue:manage",
    "price-reports:manage",
    "overview:read",
  ] as Permission[]),
  support: Object.freeze([...BUYER, "enquiries:manage", "overview:read"] as Permission[]),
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
  ] as Permission[]),
});
