/**
 * MIDDLEWARE: route guards. Put one in a route's `preHandler`; it runs before the
 * controller and either sets `request.principal` or stops the request with 401/403.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Principal, Role, TokenVerifier } from "../auth/token-verifier.js";
import { ProblemError } from "../errors/problem.js";

declare module "fastify" {
  interface FastifyRequest {
    /** The signed-in caller. Set only on routes guarded by requireUser or requireRole. */
    principal?: Principal;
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

/** The caller on a guarded route. Throws if the route forgot its guard. */
export function principalOf(request: FastifyRequest): Principal {
  if (!request.principal) throw new Error("route has no requireUser/requireRole guard");
  return request.principal;
}
