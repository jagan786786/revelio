/**
 * CONTROLLER: the HTTP side of fair-price. Each method does the same four things:
 *   1. parse the request with a schema (400 if invalid)
 *   2. call one service method
 *   3. set cache headers
 *   4. map the result to JSON
 * No business rules here (that is the service) and no SQL (that is the repository).
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { importBody } from "../../../shared/database/import-rows.js";
import { cacheControl, PUBLIC_CACHE_SECONDS } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { paise } from "../../../shared/utils/money.js";
import { secondsLeftInIndiaDay, systemClock, type Clock } from "../../../shared/utils/time.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  toFairPriceJson,
  toPriceRecordJson,
  toPublishedPriceJson,
  toVariantJson,
} from "../dto/fair-price.response.js";
import {
  correctPriceBody,
  fairPriceQuery,
  newExShowroomPriceBody,
  priceIdParams,
  priceListQuery,
  withdrawBody,
} from "../dto/fair-price.request.js";
import type { PriceRecordService } from "../services/price-record.service.js";
import type { FairPriceService } from "../services/fair-price.service.js";

export class FairPriceController {
  constructor(
    private readonly service: FairPriceService,
    private readonly records: PriceRecordService,
    /** Decides how long a "today" price may be cached. Must match the service's clock. */
    private readonly clock: Clock = systemClock,
  ) {}

  /** GET /v1/variants */
  listVariants = async (_request: FastifyRequest, reply: FastifyReply) => {
    const variants = await this.service.listVariants();
    // Not cached by browsers or a CDN either, so a car an admin adds shows on the next visit.
    return ok(reply, { data: variants.map(toVariantJson) }, cacheControl.noStore);
  };

  /** GET /v1/fair-price */
  getFairPrice = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(fairPriceQuery, request.query);
    const result = await this.service.calculate(query);
    // With an explicit date the answer is stable. Without one it is "today's price", which
    // must not outlive that day in India: cache it only until midnight IST, with no stale
    // serving, or a cache could hand out yesterday's rules (an expired EV waiver, say).
    const cache =
      query.asOf === undefined
        ? cacheControl.publicFor(
            Math.min(PUBLIC_CACHE_SECONDS, secondsLeftInIndiaDay(result.asOf, this.clock())),
          )
        : cacheControl.public;
    return ok(reply, toFairPriceJson(result), cache);
  };

  /** POST /v1/admin/ex-showroom-prices (admin) */
  publishExShowroomPrice = async (request: FastifyRequest, reply: FastifyReply) => {
    const { confirmUnusual, reviewedWarning, amountPaise, ...body } = parseOrThrow(
      newExShowroomPriceBody,
      request.body,
    );
    const { userId } = principalOf(request);

    const published = await this.service.publishExShowroomPrice(
      { ...body, amount: paise(amountPaise), createdBy: userId },
      { confirmUnusual, reviewedWarning },
    );
    request.log.info(
      { priceId: published.id, variantId: published.variantId, userId },
      "published ex-showroom price",
    );

    return created(reply, toPublishedPriceJson(published));
  };

  /** GET /v1/admin/ex-showroom-prices: every version, newest first */
  listPrices = async (request: FastifyRequest, reply: FastifyReply) => {
    const { variantId, stateCode, after } = parseOrThrow(priceListQuery, request.query);
    const page = await this.records.list(
      { variantId: variantId ?? null, stateCode: stateCode ?? null },
      after ?? null,
    );
    return ok(
      reply,
      { data: page.items.map(toPriceRecordJson), nextAfter: page.nextAfter },
      cacheControl.private,
    );
  };

  /** POST /v1/admin/ex-showroom-prices/:priceId/correct */
  correctPrice = async (request: FastifyRequest, reply: FastifyReply) => {
    const { priceId } = parseOrThrow(priceIdParams, request.params);
    const { amountPaise, ...body } = parseOrThrow(correctPriceBody, request.body);
    const { userId } = principalOf(request);
    return created(
      reply,
      await this.records.correct(priceId, { ...body, amount: paise(amountPaise), by: userId }),
    );
  };

  /** POST /v1/admin/imports/ex-showroom-prices { rows, save, confirmUnusual } */
  importPrices = async (request: FastifyRequest, reply: FastifyReply) => {
    const { rows, ...options } = parseOrThrow(importBody, request.body);
    const { userId } = principalOf(request);
    return ok(reply, await this.records.import(rows, { ...options, by: userId }));
  };

  /** POST /v1/admin/ex-showroom-prices/:priceId/withdraw */
  withdrawPrice = async (request: FastifyRequest, reply: FastifyReply) => {
    const { priceId } = parseOrThrow(priceIdParams, request.params);
    const { reason } = parseOrThrow(withdrawBody, request.body);
    return ok(reply, await this.records.withdraw(priceId, reason, principalOf(request).userId));
  };
}
