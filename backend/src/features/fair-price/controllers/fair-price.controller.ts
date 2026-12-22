/**
 * CONTROLLER: the HTTP side of fair-price. Each method does the same four things:
 *   1. parse the request with a schema (400 if invalid)
 *   2. call one service method
 *   3. set cache headers
 *   4. map the result to JSON
 * No business rules here (that is the service) and no SQL (that is the repository).
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl, PUBLIC_CACHE_SECONDS } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { paise } from "../../../shared/utils/money.js";
import { secondsLeftInIndiaDay, systemClock, type Clock } from "../../../shared/utils/time.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  toFairPriceJson,
  toPublishedPriceJson,
  toVariantJson,
} from "../dto/fair-price.response.js";
import { fairPriceQuery, newExShowroomPriceBody } from "../dto/fair-price.request.js";
import type { FairPriceService } from "../services/fair-price.service.js";

export class FairPriceController {
  constructor(
    private readonly service: FairPriceService,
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
    const body = parseOrThrow(newExShowroomPriceBody, request.body);
    const { userId } = principalOf(request);

    const published = await this.service.publishExShowroomPrice({
      ...body,
      amount: paise(body.amountPaise),
      createdBy: userId,
    });
    request.log.info(
      { priceId: published.id, variantId: published.variantId, userId },
      "published ex-showroom price",
    );

    return created(reply, toPublishedPriceJson(published));
  };
}
