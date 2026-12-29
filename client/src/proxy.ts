import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { mayBeAPage } from "@/config/navigation";
import { ADMIN_PATH_PATTERNS, isStaff, roleFromClaims } from "@/lib/roles";

/**
 * Runs before every page (Next.js 16's renamed middleware). Clerk refreshes the session
 * cookie here. Looking at cars, prices and showrooms needs no account, as in any shop. A page that
 * keeps something for the buyer (their quotes, offers, settings) does, and so do the dealers' and the
 * staff's pages: anyone else is redirected to /sign-in, then sent back where they were going.
 * Admin pages also need a staff role in the session; anyone else is sent to the home page
 * before any admin page code runs. (The API checks permissions again on every request.)
 */
const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/sso-callback(.*)",
  "/privacy",
  "/terms",
  "/",
  "/cars(.*)",
  "/compare-cars",
  "/showrooms(.*)",
  "/compare",
  "/location",
  "/calculator",
  "/quote-checker",
  "/budget",
  "/costs",
  "/market",
  "/how-we-calculate",
  "/about",
]);

const isAdminRoute = createRouteMatcher(ADMIN_PATH_PATTERNS);

export default clerkMiddleware(async (auth, request) => {
  if (isPublicRoute(request)) return;
  // Nothing to protect, and "page not found" says more than a sign-in form.
  if (!mayBeAPage(request.nextUrl.pathname)) return;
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
