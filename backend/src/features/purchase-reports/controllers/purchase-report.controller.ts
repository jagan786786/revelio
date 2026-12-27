/** CONTROLLER: what I paid, and the reviewers' list of what buyers paid. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { idempotencyHeaders } from "../../../shared/validation/fields.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  decisionBody,
  myReportsQuery,
  purchaseReportBody,
  reportIdParams,
  reportsQuery,
  showroomsQuery,
} from "../dto/purchase-report.request.js";
import type { PurchaseReportService } from "../services/purchase-report.service.js";

export class PurchaseReportController {
  constructor(private readonly service: PurchaseReportService) {}

  /** POST /v1/purchase-reports: 201, or 200 with the same report for a retry */
  report = async (request: FastifyRequest, reply: FastifyReply) => {
    const { "idempotency-key": key } = parseOrThrow(idempotencyHeaders, request.headers);
    const { consent: _given, ...input } = parseOrThrow(purchaseReportBody, request.body);
    const stored = await this.service.report(principalOf(request).userId, key, input);
    return stored.created ? created(reply, stored.report) : ok(reply, stored.report);
  };

  /** GET /v1/purchase-reports?after= */
  listMine = async (request: FastifyRequest, reply: FastifyReply) => {
    const { after } = parseOrThrow(myReportsQuery, request.query);
    const { userId } = principalOf(request);
    const { reports, nextAfter } = await this.service.listMine(userId, after ?? null);
    return ok(reply, { data: reports, nextAfter }, cacheControl.private);
  };

  /** POST /v1/purchase-reports/:reportId/withdraw */
  withdraw = async (request: FastifyRequest, reply: FastifyReply) => {
    const { reportId } = parseOrThrow(reportIdParams, request.params);
    await this.service.withdraw(principalOf(request).userId, reportId);
    return noContent(reply);
  };

  /** GET /v1/purchase-reports/showrooms?variantId= */
  showrooms = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId } = parseOrThrow(showroomsQuery, request.query);
    return ok(reply, { data: await this.service.showroomsFor(variantId) }, cacheControl.private);
  };

  /** GET /v1/admin/purchase-reports?status=&after= */
  listAll = async (request: FastifyRequest, reply: FastifyReply) => {
    const { status, after } = parseOrThrow(reportsQuery, request.query);
    const { reports, nextAfter } = await this.service.listAll(status ?? null, after ?? null);
    return ok(reply, { data: reports, nextAfter }, cacheControl.noStore);
  };

  /** POST /v1/admin/purchase-reports/:reportId/decision */
  decide = async (request: FastifyRequest, reply: FastifyReply) => {
    const { reportId } = parseOrThrow(reportIdParams, request.params);
    const body = parseOrThrow(decisionBody, request.body);
    await this.service.decide({ ...body, reportId, by: principalOf(request).userId });
    return noContent(reply);
  };
}
