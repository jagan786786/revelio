/**
 * CONTROLLER: send an enquiry, list mine. Signed-in only; replies are private.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  enquiryIdParams,
  idempotencyHeaders,
  inboxQuery,
  newEnquiryBody,
  noteBody,
  purchaseBody,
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

  /** POST /v1/enquiries/:enquiryId/purchase { bought } */
  answerPurchase = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    const { bought } = parseOrThrow(purchaseBody, request.body);
    await this.service.answerPurchase(enquiryId, principalOf(request).userId, bought);
    return noContent(reply);
  };

  /** GET /v1/admin/enquiries?status=&q=&showroomId=&after= */
  listInbox = async (request: FastifyRequest, reply: FastifyReply) => {
    const { status, after, q, showroomId } = parseOrThrow(inboxQuery, request.query);
    const page = await this.service.listInbox(
      { status: status ?? null, search: q ?? null, showroomId: showroomId ?? null },
      after ?? null,
    );
    return ok(
      reply,
      { data: page.enquiries.map(toAdminEnquiryJson), nextAfter: page.nextAfter },
      cacheControl.private,
    );
  };

  /** PATCH /v1/admin/enquiries/:enquiryId { status, reason? } */
  changeStatus = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    const { status, reason } = parseOrThrow(statusChangeBody, request.body);
    const { userId } = principalOf(request);
    const enquiry = await this.service.changeStatus(enquiryId, status, { by: userId, reason });
    return ok(reply, toAdminEnquiryJson(enquiry));
  };

  /** GET /v1/admin/enquiries/:enquiryId */
  getDetail = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    const { enquiry, notes, events } = await this.service.getDetail(enquiryId);
    return ok(reply, { enquiry: toAdminEnquiryJson(enquiry), notes, events }, cacheControl.private);
  };

  /** POST /v1/admin/enquiries/:enquiryId/contact: the buyer's number; who asked is logged */
  viewContact = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    const { userId } = principalOf(request);
    return ok(reply, await this.service.viewContact(enquiryId, userId), cacheControl.noStore);
  };

  /** POST /v1/admin/enquiries/:enquiryId/whatsapp-message: a chat with the showroom; logged */
  writeWhatsApp = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    const { userId } = principalOf(request);
    return ok(reply, await this.service.writeWhatsApp(enquiryId, userId), cacheControl.noStore);
  };

  /** POST /v1/admin/enquiries/:enquiryId/notes */
  addNote = async (request: FastifyRequest, reply: FastifyReply) => {
    const { enquiryId } = parseOrThrow(enquiryIdParams, request.params);
    const { body } = parseOrThrow(noteBody, request.body);
    const { userId } = principalOf(request);
    return created(reply, await this.service.addNote(enquiryId, body, userId));
  };
}
