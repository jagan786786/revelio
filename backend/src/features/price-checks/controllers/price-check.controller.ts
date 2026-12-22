/**
 * CONTROLLER: the caller's own price checks. Replies are private.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { priceCheckBody } from "../dto/price-check.request.js";
import type { PriceCheckService } from "../services/price-check.service.js";

export class PriceCheckController {
  constructor(private readonly service: PriceCheckService) {}

  /** PUT /v1/price-checks: idempotent, the same inputs update one record. */
  save = async (request: FastifyRequest, reply: FastifyReply) => {
    const check = parseOrThrow(priceCheckBody, request.body);
    return ok(reply, await this.service.save(principalOf(request).userId, check));
  };

  /** GET /v1/price-checks */
  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const data = await this.service.list(principalOf(request).userId);
    return ok(reply, { data }, cacheControl.private);
  };

  /** DELETE /v1/price-checks: clears the caller's history. */
  clear = async (request: FastifyRequest, reply: FastifyReply) => {
    await this.service.clear(principalOf(request).userId);
    return noContent(reply);
  };
}
