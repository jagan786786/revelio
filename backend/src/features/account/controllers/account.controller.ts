/**
 * CONTROLLER: the signed-in caller, as the API sees them. The app calls this to confirm
 * that the session it holds is accepted here (same Clerk instance, allowed origin, not
 * expired). Profile fields (name, email) stay in Clerk; the API stores none of them yet.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";
import { ROLE_PERMISSIONS } from "../../../shared/auth/permissions.js";
import { principalOf } from "../../../shared/middleware/auth.js";

export class AccountController {
  /**
   * GET /v1/me. Includes what this session may do, from the same table the API enforces, so
   * the app shows exactly the actions the API will accept (no UI/API mismatch).
   */
  me = (request: FastifyRequest, reply: FastifyReply) => {
    const { userId, role, sessionId } = principalOf(request);
    return ok(
      reply,
      { userId, role, sessionId, permissions: ROLE_PERMISSIONS[role] },
      cacheControl.private,
    );
  };
}
