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
import { ok } from "../../../shared/http/reply.js";
import { paise } from "../../../shared/utils/money.js";
import { secondsLeftInIndiaDay, systemClock, type Clock } from "../../../shared/utils/time.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { toVariantJson } from "../../../shared/http/variant.response.js";
import { toBudgetJson, toCarsJson, toFairPriceJson } from "../dto/fair-price.response.js";
import { budgetQuery, carsQuery, fairPriceQuery } from "../dto/fair-price.request.js";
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

  /** GET /v1/cars */
  listCars = async (request: FastifyRequest, reply: FastifyReply) => {
    const found = await this.service.listCars(parseOrThrow(carsQuery, request.query));
    return ok(reply, toCarsJson(found), cacheControl.noStore);
  };

  /** GET /v1/budget-matches */
  matchBudget = async (request: FastifyRequest, reply: FastifyReply) => {
    const { budgetPaise, ...purchase } = parseOrThrow(budgetQuery, request.query);
    const found = await this.service.matchBudget({ ...purchase, budget: paise(budgetPaise) });
    return ok(reply, toBudgetJson(found), cacheControl.noStore);
  };
}
