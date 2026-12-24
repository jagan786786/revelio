import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { ADMIN_PATH_PATTERNS, isStaff, roleFromClaims } from "@/lib/roles";

/**
 * Runs before every page (Next.js 16's renamed middleware). Clerk refreshes the session
 * cookie here, and every page except the sign-in flow and the legal pages needs a signed-in user:
 * anyone else is redirected to /sign-in, then sent back where they were going.
 * Admin pages also need a staff role in the session; anyone else is sent to the dashboard
 * before any admin page code runs. (The API checks permissions again on every request.)
 */
const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/sso-callback(.*)",
  "/privacy",
  "/terms",
]);

const isAdminRoute = createRouteMatcher(ADMIN_PATH_PATTERNS);

export default clerkMiddleware(async (auth, request) => {
  if (isPublicRoute(request)) return;
  const { sessionClaims } = await auth.protect();
  if (isAdminRoute(request) && !isStaff(roleFromClaims(sessionClaims))) {
    return NextResponse.redirect(new URL("/", request.url));
  }
});

export const config = {
  matcher: [
    // Every path except Next.js internals and static files…
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // …and always for API routes.
    "/(api|trpc)(.*)",
  ],
};
