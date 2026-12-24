/** Stands in for @clerk/nextjs/server in the browser tests, so src/proxy.ts itself is tested. */
import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "./session";

export const createRouteMatcher = (patterns: string[]) => {
  const rules = patterns.map((pattern) => new RegExp(`^${pattern}$`));
  return (request: NextRequest) => rules.some((rule) => rule.test(request.nextUrl.pathname));
};

type Auth = { protect: () => Promise<{ sessionClaims: { metadata: { role: string } } }> };
type Handler = (auth: Auth, request: NextRequest) => Promise<Response | undefined>;

class SignedOut extends Error {}

export const clerkMiddleware = (handler: Handler) => async (request: NextRequest) => {
  const role = request.cookies.get(SESSION_COOKIE)?.value;
  const protect = () =>
    role
      ? Promise.resolve({ sessionClaims: { metadata: { role } } })
      : Promise.reject(new SignedOut());
  try {
    return await handler({ protect }, request);
  } catch (error) {
    if (!(error instanceof SignedOut)) throw error;
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }
};
