/**
 * MIDDLEWARE: who is calling. The access-control plugin (shared/security/access-control.ts)
 * authenticates routes that declare a permission; controllers read the caller here.
 */
import type { FastifyRequest } from "fastify";
import type { Principal, TokenVerifier } from "../auth/token-verifier.js";
import { httpErrors } from "../errors/http-errors.js";

declare module "fastify" {
  interface FastifyRequest {
    /** The signed-in caller. Set by access control; on public routes only if they are signed in. */
    principal?: Principal;
  }
}

/** The signed-in caller (or a 401). Used by the access-control plugin. */
export async function authenticateRequest(
  verifier: TokenVerifier,
  request: FastifyRequest,
): Promise<Principal> {
  const token = bearerToken(request.headers.authorization);
  if (token === null) {
    throw httpErrors.unauthorized();
  }
  try {
    return await verifier.verify(token);
  } catch (error) {
    // Log why (expired, bad signature, pending…) for us; tell the caller only that it failed.
    request.log.info({ reason: (error as Error).message }, "rejected session token");
    throw httpErrors.unauthorized("Your session is invalid or has expired.");
  }
}

/** The caller on a route that doesn't need one: null if not signed in or the token is no good. */
export async function identifyCaller(
  verifier: TokenVerifier,
  request: FastifyRequest,
): Promise<Principal | null> {
  const token = bearerToken(request.headers.authorization);
  return token === null ? null : verifier.verify(token).catch(() => null);
}

function bearerToken(header: string | undefined): string | null {
  const match = header === undefined ? null : /^Bearer ([A-Za-z0-9._~+/=-]+)$/.exec(header);
  return match?.[1] ?? null;
}

/** The caller on a guarded route. Throws if the route forgot its guard. */
export function principalOf(request: FastifyRequest): Principal {
  if (!request.principal) throw new Error("route has no permission in config.access");
  return request.principal;
}
