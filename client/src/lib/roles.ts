/**
 * Roles as the app sees them. The API enforces permissions on every request; the app uses
 * the role only to decide which pages and links to offer.
 */
export type Role = "admin" | "user";

/** Pages only admins may open (checked on the server in proxy.ts, before any page code runs). */
export const ADMIN_PATH_PATTERNS = ["/admin(.*)"];

/** The role in a Clerk session's claims; anything missing or unknown counts as a buyer. */
export function roleFromClaims(claims: { metadata?: { role?: unknown } } | null | undefined): Role {
  return claims?.metadata?.role === "admin" ? "admin" : "user";
}
