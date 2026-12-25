/** CONTROLLER: a buyer's own reports, and the staff list of all of them. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { idempotencyHeaders } from "../../../shared/validation/fields.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  answerBody,
  myReportsQuery,
  priceReportBody,
  reportIdParams,
  reportsQuery,
} from "../dto/price-report.request.js";
import type { PriceReportService } from "../services/price-report.service.js";

export class PriceReportController {
  constructor(private readonly service: PriceReportService) {}

  /** POST /v1/price-reports: 201, or 200 with the same report for a retry */
  report = async (request: FastifyRequest, reply: FastifyReply) => {
    const { "idempotency-key": key } = parseOrThrow(idempotencyHeaders, request.headers);
    const body = parseOrThrow(priceReportBody, request.body);
    const stored = await this.service.report({ ...body, key, userId: principalOf(request).userId });
    return stored.created ? created(reply, stored.report) : ok(reply, stored.report);
  };

  /** GET /v1/price-reports?after= */
  listMine = async (request: FastifyRequest, reply: FastifyReply) => {
    const { after } = parseOrThrow(myReportsQuery, request.query);
    const { userId } = principalOf(request);
    const { reports, nextAfter } = await this.service.listMine(userId, after ?? null);
    return ok(reply, { data: reports, nextAfter }, cacheControl.private);
  };

  /** GET /v1/admin/price-reports?status=&after= */
  listAll = async (request: FastifyRequest, reply: FastifyReply) => {
    const { status, after } = parseOrThrow(reportsQuery, request.query);
    const { reports, nextAfter } = await this.service.listAll(status ?? null, after ?? null);
    return ok(reply, { data: reports, nextAfter }, cacheControl.noStore);
  };

  /** PATCH /v1/admin/price-reports/:reportId */
  answer = async (request: FastifyRequest, reply: FastifyReply) => {
    const { reportId } = parseOrThrow(reportIdParams, request.params);
    const body = parseOrThrow(answerBody, request.body);
    await this.service.answer({ ...body, reportId, by: principalOf(request).userId });
    return noContent(reply);
  };
}
