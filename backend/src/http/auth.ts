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

export type Principal = { userId: string; role: Role };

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
    const metadata = claims.metadata as { role?: unknown } | undefined;
    return { userId: claims.sub, role: metadata?.role === "admin" ? "admin" : "user" };
  }
}

/**
 * A Fastify preHandler that lets the request through only for a signed-in caller with
 * `role`. 401 when there's no valid token, 403 when the caller lacks the role.
 */
export function requireRole(verifier: TokenVerifier, role: Role) {
  return async function authorize(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
    const token = bearerToken(request.headers.authorization);
    if (token === null) {
      throw new ProblemError(401, "unauthenticated", "Sign in to use this endpoint.");
    }

    let principal: Principal;
    try {
      principal = await verifier.verify(token);
    } catch (error) {
      // Log why (expired, bad signature…) for us; tell the caller only that it failed.
      request.log.info({ reason: (error as Error).message }, "rejected session token");
      throw new ProblemError(401, "unauthenticated", "Your session is invalid or has expired.");
    }

    if (principal.role !== role) {
      request.log.warn({ userId: principal.userId, role }, "forbidden: missing role");
      throw new ProblemError(403, "forbidden", "You don't have access to this endpoint.");
    }
    request.principal = principal;
  };
}

function bearerToken(header: string | undefined): string | null {
  const match = header === undefined ? null : /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(header);
  return match?.[1] ?? null;
}
