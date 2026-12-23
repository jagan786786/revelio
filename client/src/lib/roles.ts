/**
 * Roles as the app sees them. The API enforces permissions on every request; the app uses
 * the role only to decide which pages and links to offer.
 */
/** People who work on FairQuote; what each may do is the API's permission table. */
export const STAFF_ROLES = ["admin", "editor", "support"] as const;
export type Role = (typeof STAFF_ROLES)[number] | "user";

/** Pages only staff may open (checked on the server in proxy.ts, before any page code runs). */
export const ADMIN_PATH_PATTERNS = ["/admin(.*)"];

/** The role in a Clerk session's claims; anything missing or unknown counts as a buyer. */
export function roleFromClaims(claims: { metadata?: { role?: unknown } } | null | undefined): Role {
  const role = claims?.metadata?.role;
  return STAFF_ROLES.find((staffRole) => staffRole === role) ?? "user";
}

export const isStaff = (role: Role) => role !== "user";
