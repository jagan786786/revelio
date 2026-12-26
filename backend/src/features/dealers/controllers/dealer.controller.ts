/** CONTROLLER: a dealer's own page, their branches and team, and the administrators who verify them. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { created, noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { idempotencyHeaders } from "../../../shared/validation/fields.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  applicationBody,
  applicationParams,
  applicationsQuery,
  branchBody,
  branchDecisionBody,
  branchParams,
  dealerDecisionBody,
  invitationBody,
  invitationParams,
  joinBody,
  memberParams,
  reportQuery,
  showroomSearch,
} from "../dto/dealer.request.js";
import type { DealerService } from "../services/dealer.service.js";

export class DealerController {
  constructor(private readonly service: DealerService) {}

  /** POST /v1/dealer-applications: 201, or 200 with the same one for a retry */
  apply = async (request: FastifyRequest, reply: FastifyReply) => {
    const { "idempotency-key": key } = parseOrThrow(idempotencyHeaders, request.headers);
    const input = parseOrThrow(applicationBody, request.body);
    const made = await this.service.apply(principalOf(request).userId, key, input);
    const { created: isNew, ...application } = made;
    return isNew ? created(reply, application) : ok(reply, application);
  };

  /** GET /v1/dealer */
  workspace = async (request: FastifyRequest, reply: FastifyReply) =>
    ok(reply, await this.service.workspace(principalOf(request).userId));

  /** GET /v1/dealer/showrooms?q= */
  findShowrooms = async (request: FastifyRequest, reply: FastifyReply) => {
    const { q } = parseOrThrow(showroomSearch, request.query);
    return ok(reply, { data: await this.service.findShowrooms(principalOf(request).userId, q) });
  };

  /** POST /v1/dealer/branches */
  requestBranch = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId, evidenceRef } = parseOrThrow(branchBody, request.body);
    const { userId } = principalOf(request);
    return created(reply, await this.service.requestBranch(userId, showroomId, evidenceRef));
  };

  /** GET /v1/dealer/branches/:branchId/team */
  team = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    return ok(reply, await this.service.team(principalOf(request).userId, branchId));
  };

  /** POST /v1/dealer/branches/:branchId/invitations: the code is in this reply only */
  invite = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const invitation = parseOrThrow(invitationBody, request.body);
    const { userId } = principalOf(request);
    return created(reply, await this.service.invite(userId, branchId, invitation));
  };

  /** DELETE /v1/dealer/branches/:branchId/invitations/:invitationId */
  withdrawInvitation = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId, invitationId } = parseOrThrow(invitationParams, request.params);
    await this.service.withdrawInvitation(principalOf(request).userId, branchId, invitationId);
    return noContent(reply);
  };

  /** POST /v1/dealer/memberships { code } */
  join = async (request: FastifyRequest, reply: FastifyReply) => {
    const { code } = parseOrThrow(joinBody, request.body);
    return created(reply, await this.service.join(principalOf(request).userId, code));
  };

  /** DELETE /v1/dealer/branches/:branchId/team/:membershipId */
  removeMember = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId, membershipId } = parseOrThrow(memberParams, request.params);
    await this.service.removeMember(principalOf(request).userId, branchId, membershipId);
    return noContent(reply);
  };

  /** GET /v1/dealer/branches/:branchId/report?from=&to= */
  report = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const period = parseOrThrow(reportQuery, request.query);
    return ok(reply, await this.service.report(principalOf(request).userId, branchId, period));
  };

  /** GET /v1/admin/dealer-applications?status=&after= */
  listApplications = async (request: FastifyRequest, reply: FastifyReply) => {
    const { status, after } = parseOrThrow(applicationsQuery, request.query);
    const { items, nextAfter } = await this.service.listApplications(status ?? null, after ?? null);
    return ok(reply, { data: items, nextAfter });
  };

  /** POST /v1/admin/dealer-applications/:dealerId/decision */
  decideDealer = async (request: FastifyRequest, reply: FastifyReply) => {
    const { dealerId } = parseOrThrow(applicationParams, request.params);
    const body = parseOrThrow(dealerDecisionBody, request.body);
    await this.service.decideDealer(dealerId, { ...body, by: principalOf(request).userId });
    return noContent(reply);
  };

  /** POST /v1/admin/dealer-branches/:branchId/decision */
  decideBranch = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const body = parseOrThrow(branchDecisionBody, request.body);
    await this.service.decideBranch(branchId, { ...body, by: principalOf(request).userId });
    return noContent(reply);
  };
}
