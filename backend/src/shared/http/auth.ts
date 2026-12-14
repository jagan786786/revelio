/**
 * Authentication with Clerk.
 *
 * Clerk signs a short-lived session token (a JWT) in the browser. The API never sees a
 * password: it only checks that token's signature, expiry and issuing origin, then reads the
 * user id and role from its claims. Roles live in the user's Clerk `publicMetadata` and are
 * copied into the token by a session-token template:
 *
 *     { "metadata": "{{user.public_metadata}}" }
 *
 * The rest of the app depends on `TokenVerifier`, not on Clerk, so tests use a fake and a
 * switch to another provider (Firebase, Auth0) only means writing another verifier.
 */
import { verifyToken } from "@clerk/backend";
import type { FastifyReply, FastifyRequest } from "fastify";
import { ProblemError } from "./problem.js";

export type Role = "admin" | "user";

export type Principal = {
  userId: string;
  role: Role;
  /** The Clerk session the token belongs to, so a sign-out revokes exactly this one. */
  sessionId: string | null;
};

export interface TokenVerifier {
  /** Resolves the caller, or rejects if the token is invalid, expired or not ours. */
  verify(token: string): Promise<Principal>;
}

declare module "fastify" {
  interface FastifyRequest {
    principal?: Principal;
  }
}

export type ClerkVerifierOptions = {
  secretKey: string;
  /** Origins allowed to have issued the token, e.g. https://fairquote.in. Stops a token
   *  minted for another app on the same Clerk instance from being replayed here. */
  authorizedParties: string[];
  /** Optional PEM public key: verifies without fetching Clerk's JWKS over the network. */
  jwtKey?: string | undefined;
};

export class ClerkTokenVerifier implements TokenVerifier {
  constructor(private readonly options: ClerkVerifierOptions) {}

  async verify(token: string): Promise<Principal> {
    const claims: Record<string, unknown> = await verifyToken(token, {
      secretKey: this.options.secretKey,
      authorizedParties: this.options.authorizedParties,
      jwtKey: this.options.jwtKey,
    });
    if (typeof claims.sub !== "string") throw new Error("Session token has no subject");
    // A pending session has signed in but still owes a step (set up MFA, reset a password).
    // It must not reach the API until that step is done.
    if (claims.sts === "pending") throw new Error("Session is pending a required task");
    const metadata = claims.metadata as { role?: unknown } | undefined;
    return {
      userId: claims.sub,
      role: metadata?.role === "admin" ? "admin" : "user",
      sessionId: typeof claims.sid === "string" ? claims.sid : null,
    };
  }
}

/**
 * A Fastify preHandler that lets the request through only for a signed-in caller, and puts
 * them on `request.principal`. 401 when the token is missing, invalid, expired or pending.
 */
export function requireUser(verifier: TokenVerifier) {
  return async function authenticate(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    request.principal = await authenticateRequest(verifier, request);
  };
}

/** As `requireUser`, and then 403 unless the caller has `role`. */
export function requireRole(verifier: TokenVerifier, role: Role) {
  return async function authorize(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    const principal = await authenticateRequest(verifier, request);
    if (principal.role !== role) {
      request.log.warn({ userId: principal.userId, role }, "forbidden: missing role");
      throw new ProblemError(403, "forbidden", "You don't have access to this endpoint.");
    }
    request.principal = principal;
  };
}

/** The signed-in caller (or a 401), shared by every protected route. */
async function authenticateRequest(
  verifier: TokenVerifier,
  request: FastifyRequest,
): Promise<Principal> {
  const token = bearerToken(request.headers.authorization);
  if (token === null) {
    throw new ProblemError(401, "unauthenticated", "Sign in to use this endpoint.");
  }
  try {
    return await verifier.verify(token);
  } catch (error) {
    // Log why (expired, bad signature, pending…) for us; tell the caller only that it failed.
    request.log.info({ reason: (error as Error).message }, "rejected session token");
    throw new ProblemError(401, "unauthenticated", "Your session is invalid or has expired.");
  }
}

function bearerToken(header: string | undefined): string | null {
  const match = header === undefined ? null : /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(header);
  return match?.[1] ?? null;
}
