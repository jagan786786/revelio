import { authRoutes } from "@/config/clerk";

/**
 * Where to go after signing in. Clerk adds `redirect_url` when it sends a visitor to
 * /sign-in; only a path on this same site is followed, so a crafted link can't use the sign-in
 * page to bounce someone to another site (an open redirect).
 */
export function safeRedirectPath(target: string | null | undefined, origin: string): string {
  if (!target) return authRoutes.afterAuth;
  try {
    const url = new URL(target, origin);
    if (url.origin !== origin) return authRoutes.afterAuth;
    // Never send someone who just signed in back into the sign-in flow.
    if (url.pathname.startsWith(authRoutes.signIn) || url.pathname.startsWith(authRoutes.signUp)) {
      return authRoutes.afterAuth;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return authRoutes.afterAuth;
  }
}
