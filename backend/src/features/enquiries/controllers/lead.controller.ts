/** CONTROLLER: enquiries, for the people of the branch they are for. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { enquiryIdParams } from "../dto/enquiry.request.js";
import {
  assigneeBody,
  branchParams,
  leadsQuery,
  progressBody,
  toLeadJson,
  toLeadsCsv,
} from "../dto/lead.dto.js";
import type { LeadService } from "../services/lead.service.js";

export class LeadController {
  constructor(private readonly service: LeadService) {}

  /** GET /v1/dealer/branches/:branchId/leads?after= */
  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const { after } = parseOrThrow(leadsQuery, request.query);
    const page = await this.service.list(principalOf(request).userId, branchId, after ?? null);
    return ok(reply, { data: page.items.map(toLeadJson), nextAfter: page.nextAfter });
  };

  /** GET /v1/dealer/branches/:branchId/leads/export: CSV */
  export = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const leads = await this.service.export(principalOf(request).userId, branchId);
    return reply
      .header("cache-control", cacheControl.noStore)
      .type("text/csv; charset=utf-8")
      .send(toLeadsCsv(leads));
  };

  /** GET /v1/dealer/leads/:enquiryId */
  get = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    return ok(reply, toLeadJson(await this.service.get(principalOf(request).userId, enquiryId)));
  };

  /** POST /v1/dealer/leads/:enquiryId/contact */
  viewContact = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    return ok(reply, await this.service.viewContact(principalOf(request).userId, enquiryId));
  };

  /** POST /v1/dealer/leads/:enquiryId/progress */
  progress = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    const { step } = parseOrThrow(progressBody, request.body);
    const { userId } = principalOf(request);
    return ok(reply, toLeadJson(await this.service.progress(userId, enquiryId, step)));
  };

  /** PUT /v1/dealer/leads/:enquiryId/assignee */
  assign = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    const { membershipId } = parseOrThrow(assigneeBody, request.body);
    await this.service.assign(principalOf(request).userId, enquiryId, membershipId);
    return noContent(reply);
  };
}
