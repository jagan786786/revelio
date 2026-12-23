/**
 * What our Clerk session token carries. Needs the session token customisation
 * { "metadata": "{{user.public_metadata}}" } (docs/auth.md → Set up Clerk).
 */
export {};

declare global {
  interface CustomJwtSessionClaims {
    metadata?: { role?: "admin" | "editor" | "support" | "user" };
  }
}
