/** CONTROLLER: the buyer's requests, and a showroom's own threads. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { created, noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import type { Clock } from "../../../shared/utils/time.js";
import { idempotencyHeaders } from "../../../shared/validation/fields.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { toLines } from "../../../shared/validation/quotation.js";
import {
  assigneeBody,
  branchParams,
  eligibleQuery,
  newRequestBody,
  pageQuery,
  requestParams,
  responseBody,
  selectBody,
} from "../dto/quote-request.request.js";
import {
  toDealerRequestDetailJson,
  toDealerRequestJson,
  toEligibleJson,
  toRequestDetailJson,
  toRequestJson,
} from "../dto/quote-request.response.js";
import type { QuoteRequestService } from "../services/quote-request.service.js";

export class QuoteRequestController {
  constructor(
    private readonly service: QuoteRequestService,
    private readonly clock: Clock,
  ) {}

  /** GET /v1/quote-requests/branches?variantId=&pincode= */
  findBranches = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId, pincode } = parseOrThrow(eligibleQuery, request.query);
    const branches = await this.service.findBranches(variantId, pincode);
    const now = this.clock();
    return ok(reply, { data: branches.map((branch) => toEligibleJson(branch, now)) });
  };

  /** POST /v1/quote-requests: 201, or 200 with the same one for a retry */
  ask = async (request: FastifyRequest, reply: FastifyReply) => {
    const { "idempotency-key": key } = parseOrThrow(idempotencyHeaders, request.headers);
    const input = parseOrThrow(newRequestBody, request.body);
    const made = await this.service.ask(principalOf(request).userId, key, input);
    const json = toRequestDetailJson(made.request, this.clock());
    return made.created ? created(reply, json) : ok(reply, json);
  };

  /** GET /v1/quote-requests?after= */
  listMine = async (request: FastifyRequest, reply: FastifyReply) => {
    const { after } = parseOrThrow(pageQuery, request.query);
    const page = await this.service.listMine(principalOf(request).userId, after ?? null);
    const now = this.clock();
    const data = page.items.map((item) => toRequestJson(item, now));
    return ok(reply, { data, nextAfter: page.nextAfter });
  };

  /** GET /v1/quote-requests/:requestId: every showroom's price, for the buyer only */
  getMine = async (request: FastifyRequest, reply: FastifyReply) => {
    const { requestId } = parseOrThrow(requestParams, request.params);
    const found = await this.service.getMine(principalOf(request).userId, requestId);
    return ok(reply, toRequestDetailJson(found, this.clock()));
  };

  /** POST /v1/quote-requests/:requestId/cancel */
  cancel = async (request: FastifyRequest, reply: FastifyReply) => {
    const { requestId } = parseOrThrow(requestParams, request.params);
    await this.service.cancel(principalOf(request).userId, requestId);
    return noContent(reply);
  };

  /** POST /v1/quote-requests/:requestId/select: 201, or 200 with the first result for a retry */
  select = async (request: FastifyRequest, reply: FastifyReply) => {
    const { requestId } = parseOrThrow(requestParams, request.params);
    const { consent: _consent, ...selection } = parseOrThrow(selectBody, request.body);
    const { userId } = principalOf(request);
    const chosen = await this.service.select(userId, requestId, selection);
    const json = { enquiryId: chosen.enquiryId };
    return chosen.created ? created(reply, json) : ok(reply, json);
  };

  /** GET /v1/dealer/branches/:branchId/requests?after= */
  listForBranch = async (request: FastifyRequest, reply: FastifyReply) => {
    const { branchId } = parseOrThrow(branchParams, request.params);
    const { after } = parseOrThrow(pageQuery, request.query);
    const { userId } = principalOf(request);
    const page = await this.service.listForBranch(userId, branchId, after ?? null);
    const now = this.clock();
    const data = page.items.map((item) => toDealerRequestJson(item, now));
    return ok(reply, { data, nextAfter: page.nextAfter });
  };

  /** GET /v1/dealer/requests/:requestId */
  getForDealer = async (request: FastifyRequest, reply: FastifyReply) => {
    const { requestId } = parseOrThrow(requestParams, request.params);
    const found = await this.service.getForDealer(principalOf(request).userId, requestId);
    return ok(reply, toDealerRequestDetailJson(found, this.clock()));
  };

  /** POST /v1/dealer/requests/:requestId/responses */
  respond = async (request: FastifyRequest, reply: FastifyReply) => {
    const { requestId } = parseOrThrow(requestParams, request.params);
    const body = parseOrThrow(responseBody, request.body);
    const { waitingDays, validUntil, expectedVersion } = body;
    const { userId } = principalOf(request);
    const quotation = { ...toLines(body), waitingDays, validUntil };
    const answer = await this.service.respond(userId, requestId, expectedVersion, quotation);
    const json = toDealerRequestDetailJson(answer.request, this.clock());
    return answer.created ? created(reply, json) : ok(reply, json);
  };

  /** PUT /v1/dealer/requests/:requestId/assignee */
  assign = async (request: FastifyRequest, reply: FastifyReply) => {
    const { requestId } = parseOrThrow(requestParams, request.params);
    const { membershipId } = parseOrThrow(assigneeBody, request.body);
    await this.service.assign(principalOf(request).userId, requestId, membershipId);
    return noContent(reply);
  };
}
