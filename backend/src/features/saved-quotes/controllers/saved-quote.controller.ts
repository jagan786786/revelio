/** CONTROLLER: the caller's own saved quotes. Whose they are comes from the token, never the request. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { created, noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { idempotencyHeaders } from "../../../shared/validation/fields.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  listQuery,
  quoteIdParams,
  reviseQuoteBody,
  saveQuoteBody,
  versionQuery,
} from "../dto/saved-quote.request.js";
import type { SavedQuoteService } from "../services/saved-quote.service.js";

export class SavedQuoteController {
  constructor(private readonly service: SavedQuoteService) {}

  /** POST /v1/saved-quotes: 201, or 200 with the same quote for a retry */
  save = async (request: FastifyRequest, reply: FastifyReply) => {
    const { "idempotency-key": key } = parseOrThrow(idempotencyHeaders, request.headers);
    const { name, ...input } = parseOrThrow(saveQuoteBody, request.body);
    const { userId } = principalOf(request);
    const saved = await this.service.save(userId, key, name, input);
    return saved.created ? created(reply, saved.quote) : ok(reply, saved.quote);
  };

  /** GET /v1/saved-quotes?after= */
  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const { after } = parseOrThrow(listQuery, request.query);
    const { quotes, nextAfter } = await this.service.list(
      principalOf(request).userId,
      after ?? null,
    );
    return ok(reply, { data: quotes, nextAfter }, cacheControl.private);
  };

  /** GET /v1/saved-quotes/:quoteId?version= */
  get = async (request: FastifyRequest, reply: FastifyReply) => {
    const { quoteId } = parseOrThrow(quoteIdParams, request.params);
    const { version } = parseOrThrow(versionQuery, request.query);
    const { userId } = principalOf(request);
    const quote = await this.service.get(userId, quoteId, version ?? null);
    return ok(reply, quote, cacheControl.private);
  };

  /** POST /v1/saved-quotes/:quoteId/versions */
  revise = async (request: FastifyRequest, reply: FastifyReply) => {
    const { quoteId } = parseOrThrow(quoteIdParams, request.params);
    const { expectedVersion, name, ...input } = parseOrThrow(reviseQuoteBody, request.body);
    const { userId } = principalOf(request);
    return created(reply, await this.service.revise(userId, quoteId, expectedVersion, name, input));
  };

  /** DELETE /v1/saved-quotes/:quoteId (soft) */
  remove = async (request: FastifyRequest, reply: FastifyReply) => {
    const { quoteId } = parseOrThrow(quoteIdParams, request.params);
    await this.service.remove(principalOf(request).userId, quoteId);
    return noContent(reply);
  };
}
