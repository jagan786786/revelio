/**
 * CONTROLLER: parse → call one service method → reply. No rules, no SQL.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl, PUBLIC_CACHE_SECONDS } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { paise } from "../../../shared/utils/money.js";
import { secondsLeftInIndiaDay, systemClock, type Clock } from "../../../shared/utils/time.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  comparisonQuery,
  newOfferBody,
  showroomParams,
  showroomQuery,
} from "../dto/showroom.request.js";
import { toComparisonJson, toOfferJson, toShowroomJson } from "../dto/showroom.response.js";
import type { ShowroomUseCases } from "../services/showroom.service.js";

/** Offers change during the day (admins publish them), so cache comparisons briefly. */
const OFFER_CACHE_SECONDS = 60;

export class ShowroomController {
  constructor(
    private readonly service: ShowroomUseCases,
    private readonly clock: Clock = systemClock,
  ) {}

  /** GET /v1/showrooms */
  compare = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(comparisonQuery, request.query);
    const comparison = await this.service.compare({ ...query, ranking: query.sort });
    // "Today's" comparison must not outlive the day in India (offers start and end on dates).
    const seconds = Math.min(
      OFFER_CACHE_SECONDS,
      query.asOf === undefined
        ? secondsLeftInIndiaDay(comparison.asOf, this.clock())
        : PUBLIC_CACHE_SECONDS,
    );
    return ok(reply, toComparisonJson(comparison), cacheControl.publicFor(seconds));
  };

  /** GET /v1/showrooms/:showroomId */
  getShowroom = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId } = parseOrThrow(showroomParams, request.params);
    const { asOf } = parseOrThrow(showroomQuery, request.query);
    const result = await this.service.getShowroom(showroomId, asOf);
    return ok(
      reply,
      {
        asOf: result.asOf,
        showroom: toShowroomJson(result.showroom),
        offers: result.offers.map(toOfferJson),
      },
      cacheControl.publicFor(OFFER_CACHE_SECONDS),
    );
  };

  /** GET /v1/admin/showrooms (offers:publish): every active showroom, for the offer form. */
  listShowrooms = async (_request: FastifyRequest, reply: FastifyReply) => {
    const showrooms = await this.service.listShowrooms();
    return ok(reply, { data: showrooms.map(toShowroomJson) }, cacheControl.private);
  };

  /** POST /v1/admin/showroom-offers (admin) */
  publishOffer = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(newOfferBody, request.body);
    const { userId } = principalOf(request);
    const published = await this.service.publishOffer({
      ...body,
      charges: body.charges.map((charge) => ({
        code: charge.code,
        amount: paise(charge.amountPaise),
      })),
      benefits: body.benefits.map((benefit) => ({
        kind: benefit.kind,
        description: benefit.description,
        value: paise(benefit.valuePaise),
        conditions: benefit.conditions,
      })),
      createdBy: userId,
    });
    request.log.info(
      { offerId: published.id, showroomId: body.showroomId, variantId: body.variantId, userId },
      "published showroom offer",
    );
    return created(reply, published);
  };
}
