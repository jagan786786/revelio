import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

/**
 * Runs before every page (Next.js 16's renamed middleware). Clerk refreshes the session
 * cookie here, and every page except the sign-in and sign-up flow needs a signed-in user:
 * anyone else is redirected to /sign-in, then sent back where they were going.
 */
const isPublicRoute = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)", "/sso-callback(.*)"]);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) await auth.protect();
});

export const config = {
  matcher: [
    // Every path except Next.js internals and static files…
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // …and always for API routes.
    "/(api|trpc)(.*)",
  ],
};
