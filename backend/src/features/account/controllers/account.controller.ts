/**
 * CONTROLLER: the signed-in caller, as the API sees them. The app calls this to confirm
 * that the session it holds is accepted here (same Clerk instance, allowed origin, not
 * expired). Profile fields (name, email) stay in Clerk; the API stores none of them yet.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";

export class AccountController {
  /** GET /v1/me */
  me = (request: FastifyRequest, reply: FastifyReply) => {
    const { userId, role, sessionId } = principalOf(request);
    return ok(reply, { userId, role, sessionId }, cacheControl.private);
  };

  /** GET /v1/me when sign-in isn't configured: say so rather than 404. */
  authUnavailable = () => {
    throw httpErrors.serviceUnavailable(
      "auth_unavailable",
      "Sign-in isn't configured on this server.",
    );
  };
}
