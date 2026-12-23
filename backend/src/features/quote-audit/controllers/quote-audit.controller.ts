/**
 * CONTROLLER: parse the quote → audit it → reply. Nothing is stored, so the reply is never
 * cached by a shared cache (it echoes the buyer's numbers).
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";
import { paise } from "../../../shared/utils/money.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { quoteAuditBody } from "../dto/quote-audit.request.js";
import { toQuoteAuditJson } from "../dto/quote-audit.response.js";
import type { QuoteAudit, QuoteToAudit } from "../models/quote-audit.model.js";

/** Audits a quote; `fairPrice` is the fair price it used, as GET /v1/fair-price shows it. */
export interface QuoteAuditUseCase {
  audit(quote: QuoteToAudit): Promise<{ audit: QuoteAudit; fairPrice: object }>;
}

export class QuoteAuditController {
  constructor(private readonly service: QuoteAuditUseCase) {}

  /** POST /v1/quote-audits */
  audit = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(quoteAuditBody, request.body);
    const { audit, fairPrice } = await this.service.audit({
      ...body,
      lines: body.lines.map((line) => ({ code: line.code, amount: paise(line.amountPaise) })),
    });
    return ok(reply, { ...toQuoteAuditJson(audit), fairPrice }, cacheControl.private);
  };
}
