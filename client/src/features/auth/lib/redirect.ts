import { authRoutes } from "@/config/clerk";

/** To sign in and come back to where they were. */
export const signInHref = (path: string): string =>
  path === authRoutes.afterAuth
    ? authRoutes.signIn
    : `${authRoutes.signIn}?${new URLSearchParams({ redirect_url: path }).toString()}`;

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
