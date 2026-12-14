/**
 * CONTROLLER: the signed-in caller, as the API sees them. The app calls this to confirm
 * that the session it holds is accepted here (same Clerk instance, allowed origin, not
 * expired). Profile fields (name, email) stay in Clerk; the API stores none of them yet.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { ProblemError, sendProblem } from "../../shared/errors/problem.js";
import { cacheControl } from "../../shared/http/cache.js";
import { principalOf } from "../../shared/middleware/auth.js";

export class AccountController {
  /** GET /v1/me */
  me = (request: FastifyRequest, reply: FastifyReply) => {
    const { userId, role, sessionId } = principalOf(request);
    return reply.header("cache-control", cacheControl.private).send({ userId, role, sessionId });
  };

  /** GET /v1/me when sign-in isn't configured: say so rather than 404. */
  authUnavailable = (request: FastifyRequest, reply: FastifyReply) =>
    sendProblem(
      new ProblemError(503, "auth_unavailable", "Sign-in isn't configured on this server."),
      request,
      reply,
    );
}
