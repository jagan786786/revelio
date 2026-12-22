/**
 * CONTROLLER: the signed-in caller, as the API sees them. The app calls this to confirm
 * that the session it holds is accepted here (same Clerk instance, allowed origin, not
 * expired). Profile fields (name, email) stay in Clerk; the API stores none of them yet.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";
import type { AccountService } from "../services/account.service.js";
import { ROLE_PERMISSIONS } from "../../../shared/auth/permissions.js";
import { principalOf } from "../../../shared/middleware/auth.js";

export class AccountController {
  constructor(private readonly service: AccountService) {}

  /**
   * GET /v1/me/data: everything we hold about the caller, as a download. Private and never
   * stored by a cache.
   */
  exportData = async (request: FastifyRequest, reply: FastifyReply) => {
    const data = await this.service.exportData(principalOf(request).userId);
    reply.header("content-disposition", 'attachment; filename="fairquote-my-data.json"');
    return ok(reply, data);
  };

  /**
   * DELETE /v1/me: closes the caller's account. Soft delete: rows are kept but marked
   * deleted, the details that identify them are blanked, and their sign-in is locked.
   */
  closeAccount = async (request: FastifyRequest, reply: FastifyReply) => {
    return ok(reply, await this.service.closeAccount(principalOf(request).userId));
  };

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
