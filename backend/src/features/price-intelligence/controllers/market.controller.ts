/** CONTROLLER: market figures for everyone, and flagged prices for reviewers. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { noContent, ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import {
  accuracyQuery,
  decisionBody,
  insuranceQuery,
  reviewIdParams,
  reviewsQuery,
  trendQuery,
} from "../dto/market.request.js";
import {
  toAccuracyJson,
  toInsuranceJson,
  toReviewJson,
  toTrendJson,
} from "../dto/market.response.js";
import type { MarketReviewService } from "../services/market-review.service.js";
import type { MarketTrendsService } from "../services/market-trends.service.js";

/** Figures with purchases in them are kept nowhere: one that is taken back is gone at once. */
const FRESH = cacheControl.noStore;
const CACHE = cacheControl.publicFor(60);

export class MarketController {
  constructor(
    private readonly trends: MarketTrendsService,
    private readonly reviews: MarketReviewService,
  ) {}

  /** GET /v1/market/trends?city=&variantId=&ownerType=&paymentMode=&metric=&from=&to= */
  trend = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(trendQuery, request.query);
    return ok(reply, toTrendJson(await this.trends.trend(query)), FRESH);
  };

  /** GET /v1/market/cities */
  cities = async (_request: FastifyRequest, reply: FastifyReply) =>
    ok(reply, { data: await this.trends.cities() }, CACHE);

  /** GET /v1/market/insurance?city=&variantId= */
  insurance = async (request: FastifyRequest, reply: FastifyReply) => {
    const { city, variantId } = parseOrThrow(insuranceQuery, request.query);
    return ok(reply, toInsuranceJson(await this.trends.insurance(city, variantId)), CACHE);
  };

  /** GET /v1/market/dealer-accuracy?city= */
  accuracy = async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = parseOrThrow(accuracyQuery, request.query);
    const { dealers, ...rest } = await this.trends.accuracy(city);
    return ok(reply, { ...rest, data: dealers.map(toAccuracyJson) }, FRESH);
  };

  /** GET /v1/admin/market/reviews?status=&after= */
  listReviews = async (request: FastifyRequest, reply: FastifyReply) => {
    const { status, after } = parseOrThrow(reviewsQuery, request.query);
    const { reviews, nextAfter } = await this.reviews.list(status ?? null, after ?? null);
    return ok(reply, { data: reviews.map(toReviewJson), nextAfter }, cacheControl.noStore);
  };

  /** POST /v1/admin/market/reviews/:reviewId/decision */
  decide = async (request: FastifyRequest, reply: FastifyReply) => {
    const { reviewId } = parseOrThrow(reviewIdParams, request.params);
    const body = parseOrThrow(decisionBody, request.body);
    await this.reviews.decide({ ...body, id: reviewId, by: principalOf(request).userId });
    return noContent(reply);
  };
}
