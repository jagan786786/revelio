/**
 * CONTROLLER: send an enquiry, list mine. Signed-in only; replies are private.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  enquiryIdParams,
  idempotencyHeaders,
  inboxQuery,
  newEnquiryBody,
  statusChangeBody,
} from "../dto/enquiry.request.js";
import {
  toAdminEnquiryJson,
  toEnquirySummaryJson,
  toReceiptJson,
} from "../dto/enquiry.response.js";
import type { EnquiryService } from "../services/enquiry.service.js";

export class EnquiryController {
  constructor(private readonly service: EnquiryService) {}

  /** POST /v1/enquiries: 201 when stored, 200 when the same Idempotency-Key is replayed. */
  create = async (request: FastifyRequest, reply: FastifyReply) => {
    const headers = parseOrThrow(idempotencyHeaders, request.headers);
    const { consent: _consent, ...body } = parseOrThrow(newEnquiryBody, request.body);
    const { userId } = principalOf(request);
    const receipt = await this.service.create({
      ...body,
      userId,
      idempotencyKey: headers["idempotency-key"],
    });
    const json = toReceiptJson(receipt);
    return receipt.created ? created(reply, json) : ok(reply, json, cacheControl.private);
  };

  /** GET /v1/enquiries */
  listMine = async (request: FastifyRequest, reply: FastifyReply) => {
    const { userId } = principalOf(request);
    const enquiries = await this.service.listMine(userId);
    return ok(reply, { data: enquiries.map(toEnquirySummaryJson) }, cacheControl.private);
  };

  /** GET /v1/admin/enquiries?status=&after= */
  listInbox = async (request: FastifyRequest, reply: FastifyReply) => {
    const { status, after } = parseOrThrow(inboxQuery, request.query);
    const page = await this.service.listInbox(status ?? null, after ?? null);
    return ok(
      reply,
      { data: page.enquiries.map(toAdminEnquiryJson), nextAfter: page.nextAfter },
      cacheControl.private,
    );
  };

  /** PATCH /v1/admin/enquiries/:enquiryId { status } */
  changeStatus = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    const { status } = parseOrThrow(statusChangeBody, request.body);
    const enquiry = await this.service.changeStatus(enquiryId, status);
    return ok(reply, toAdminEnquiryJson(enquiry));
  };
}
