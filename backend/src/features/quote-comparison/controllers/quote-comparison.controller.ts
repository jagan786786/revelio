/** CONTROLLER: compares the caller's own saved versions. Nothing is stored. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { quoteComparisonBody } from "../dto/quote-comparison.request.js";
import type { QuoteComparisonService } from "../services/quote-comparison.service.js";

export class QuoteComparisonController {
  constructor(private readonly service: QuoteComparisonService) {}

  /** POST /v1/quote-comparisons */
  compare = async (request: FastifyRequest, reply: FastifyReply) => {
    const { quotes } = parseOrThrow(quoteComparisonBody, request.body);
    const { userId } = principalOf(request);
    return ok(reply, await this.service.compare(userId, quotes), cacheControl.private);
  };
}
