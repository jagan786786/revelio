/**
 * CONTROLLER: parse → call one service method → reply. No rules, no SQL.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl, PUBLIC_CACHE_SECONDS } from "../../../shared/http/cache.js";
import { created, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { secondsLeftInIndiaDay, systemClock, type Clock } from "../../../shared/utils/time.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  comparisonQuery,
  correctOfferBody,
  importBody,
  nearbyQuery,
  newOfferBody,
  offerIdParams,
  offerListQuery,
  pricesQuery,
  reviewBody,
  showroomParams,
  showroomQuery,
  withdrawOfferBody,
} from "../dto/showroom.request.js";
import { toLines } from "../../../shared/validation/quotation.js";
import {
  toComparisonJson,
  toNearbyJson,
  toOfferJson,
  toOfferRecordJson,
  toPricesJson,
  toShowroomJson,
} from "../dto/showroom.response.js";
import type { ImportRow, OfferRecordService } from "../services/offer-record.service.js";
import type { OfferReviewService } from "../services/offer-review.service.js";
import type { ShowroomUseCases } from "../services/showroom.service.js";

/** Offers change during the day (admins publish them), so cache comparisons briefly. */
const OFFER_CACHE_SECONDS = 60;

export class ShowroomController {
  constructor(
    private readonly service: ShowroomUseCases,
    private readonly records: OfferRecordService,
    private readonly reviews: OfferReviewService,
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

  /** GET /v1/showrooms/:showroomId/prices: its quotes, for this buyer */
  getPrices = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId } = parseOrThrow(showroomParams, request.params);
    const query = parseOrThrow(pricesQuery, request.query);
    return ok(
      reply,
      toPricesJson(await this.service.getPrices(showroomId, query)),
      cacheControl.noStore,
    );
  };

  /** GET /v1/nearby-showrooms */
  listNearby = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(nearbyQuery, request.query);
    return ok(reply, toNearbyJson(await this.service.listNearby(query)), cacheControl.noStore);
  };

  /** GET /v1/showroom-offers/:offerId: can the quote an alert was about still be had? */
  getOfferStatus = async (request: FastifyRequest, reply: FastifyReply) => {
    const { offerId } = parseOrThrow(offerIdParams, request.params);
    return ok(reply, await this.service.getOfferStatus(offerId), cacheControl.noStore);
  };

  /** GET /v1/admin/showroom-offers/:offerId/reviews (reviewers): decisions and evidence */
  listReviews = async (request: FastifyRequest, reply: FastifyReply) => {
    const { offerId } = parseOrThrow(offerIdParams, request.params);
    return ok(reply, { data: await this.reviews.list(offerId) }, cacheControl.private);
  };

  /** POST /v1/admin/showroom-offers/:offerId/reviews (reviewers) */
  reviewOffer = async (request: FastifyRequest, reply: FastifyReply) => {
    const { offerId } = parseOrThrow(offerIdParams, request.params);
    const review = parseOrThrow(reviewBody, request.body);
    const { userId } = principalOf(request);
    return created(reply, await this.reviews.review(offerId, { ...review, by: userId }));
  };

  /** POST /v1/admin/showroom-offers (admin) */
  publishOffer = async (request: FastifyRequest, reply: FastifyReply) => {
    const { confirmUnusual, ...body } = parseOrThrow(newOfferBody, request.body);
    const { userId } = principalOf(request);
    const published = await this.service.publishOffer(
      { ...body, ...toLines(body), createdBy: userId },
      { confirmUnusual },
    );
    request.log.info(
      { offerId: published.id, showroomId: body.showroomId, variantId: body.variantId, userId },
      "published showroom offer",
    );
    return created(reply, published);
  };

  /** GET /v1/admin/showroom-offers: every quote, newest first */
  listOffers = async (request: FastifyRequest, reply: FastifyReply) => {
    const { showroomId, variantId, review, after } = parseOrThrow(offerListQuery, request.query);
    const page = await this.records.list(
      {
        showroomId: showroomId ?? null,
        variantId: variantId ?? null,
        toReview: review === "waiting",
      },
      after ?? null,
    );
    return ok(
      reply,
      { data: page.items.map(toOfferRecordJson), nextAfter: page.nextAfter },
      cacheControl.private,
    );
  };

  /** POST /v1/admin/showroom-offers/:offerId/correct */
  correctOffer = async (request: FastifyRequest, reply: FastifyReply) => {
    const { offerId } = parseOrThrow(offerIdParams, request.params);
    const { confirmUnusual, reason, ...body } = parseOrThrow(correctOfferBody, request.body);
    const { userId } = principalOf(request);
    const corrected = await this.records.correct(
      offerId,
      { ...body, ...toLines(body), createdBy: userId },
      { reason, confirmUnusual },
    );
    return created(reply, corrected);
  };

  /** POST /v1/admin/imports/showroom-offers: check many quotes, or save them all */
  importOffers = async (request: FastifyRequest, reply: FastifyReply) => {
    const { offers, save, confirmUnusual } = parseOrThrow(importBody, request.body);
    const { userId } = principalOf(request);
    const rows = offers.map((row): ImportRow => {
      const parsed = newOfferBody.safeParse(row);
      if (!parsed.success) {
        const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
        return { problem: problems.join("; ") };
      }
      const { confirmUnusual: _perRow, ...body } = parsed.data;
      return { offer: { ...body, ...toLines(body), createdBy: userId } };
    });
    return ok(reply, await this.records.import(rows, { save, confirmUnusual }));
  };

  /** POST /v1/admin/showroom-offers/:offerId/withdraw */
  withdrawOffer = async (request: FastifyRequest, reply: FastifyReply) => {
    const { offerId } = parseOrThrow(offerIdParams, request.params);
    const { reason } = parseOrThrow(withdrawOfferBody, request.body);
    return ok(reply, await this.records.withdraw(offerId, reason, principalOf(request).userId));
  };
}
