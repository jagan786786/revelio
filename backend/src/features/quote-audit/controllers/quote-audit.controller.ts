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
import type { QuoteAuditService } from "../services/quote-audit.service.js";

export class QuoteAuditController {
  constructor(private readonly service: QuoteAuditService) {}

  /** POST /v1/quote-audits */
  audit = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(quoteAuditBody, request.body);
    const audit = await this.service.audit({
      ...body,
      lines: body.lines.map((line) => ({ code: line.code, amount: paise(line.amountPaise) })),
    });
    return ok(reply, toQuoteAuditJson(audit), cacheControl.private);
  };
}
