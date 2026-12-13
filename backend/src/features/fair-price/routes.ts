/**
 * HTTP routes for the fair-price module. Validate input, call the service, shape JSON.
 * No business logic lives here.
 *
 * JSON uses camelCase and carries money as integer paise in fields ending in `Paise`, so
 * the unit is never ambiguous and no float ever crosses the wire.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { paise } from "../../shared/money.js";
import { requireRole, type TokenVerifier } from "../../shared/http/auth.js";
import { parseOrThrow } from "../../shared/http/problem.js";
import { OWNER_TYPES, PAYMENT_MODES, type FairPrice, type Variant } from "./domain.js";
import { secondsLeftInIndiaDay, type Clock, type FairPriceService } from "./service.js";

const isoDate = z.iso.date("must be a date like 2026-12-11");

const fairPriceQuery = z.strictObject({
  variantId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a variant id"),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit Indian pincode"),
  ownerType: z.enum(OWNER_TYPES).default("individual"),
  paymentMode: z.enum(PAYMENT_MODES).default("cash"),
  asOf: isoDate.optional(),
});

const newExShowroomPrice = z.strictObject({
  variantId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a variant id"),
  stateCode: z.string().regex(/^[A-Z]{2}$/, "must be a 2-letter state code like TG"),
  // ₹1 lakh to ₹10 crore: anything outside is almost certainly a typo in units.
  amountPaise: z.number().int().min(1_00_000_00).max(10_00_00_000_00),
  effectiveFrom: isoDate,
  source: z.string().trim().min(3).max(200),
  sourceUrl: z
    .url({ protocol: /^https$/ })
    .max(500)
    .nullable()
    .default(null),
});

/** Public reads can be cached by browsers and the CDN for a few minutes. */
const PUBLIC_CACHE_SECONDS = 300;
const PUBLIC_CACHE = `public, max-age=${PUBLIC_CACHE_SECONDS}, stale-while-revalidate=60`;

const DISCLAIMER =
  "Statutory charges are calculated from published rules. Insurance is a market range. " +
  "Confirm the final itemised proforma with the dealer.";

export type FairPriceRouteOptions = {
  service: FairPriceService;
  /** `null` when Clerk isn't configured: admin routes are not registered at all. */
  verifier: TokenVerifier | null;
  /** Requests per minute per IP for admin writes. */
  adminRateLimitPerMinute: number;
  /** Decides how long a "today" price may be cached. Must match the service's clock. */
  clock?: Clock;
};

export function fairPriceRoutes(app: FastifyInstance, options: FairPriceRouteOptions): void {
  const { service, verifier, clock = () => new Date() } = options;

  app.get("/v1/variants", async (_request, reply) => {
    const variants = await service.listVariants();
    return reply.header("cache-control", PUBLIC_CACHE).send({ data: variants.map(toVariantJson) });
  });

  app.get("/v1/fair-price", async (request, reply) => {
    const query = parseOrThrow(fairPriceQuery, request.query);
    const result = await service.calculate(query);
    // With an explicit date the answer is stable. Without one it is "today's price", which
    // must not outlive that day in India: cache it only until midnight IST, with no stale
    // serving, or a cache could hand out yesterday's rules (an expired EV waiver, say).
    const cacheControl =
      query.asOf === undefined ? cacheUntilEndOf(result.asOf, clock()) : PUBLIC_CACHE;
    return reply.header("cache-control", cacheControl).send(toFairPriceJson(result));
  });

  if (verifier === null) {
    app.log.warn("CLERK_SECRET_KEY is not set: admin routes are disabled");
    return;
  }

  app.post(
    "/v1/admin/ex-showroom-prices",
    {
      preHandler: requireRole(verifier, "admin"),
      config: { rateLimit: { max: options.adminRateLimitPerMinute, timeWindow: "1 minute" } },
    },
    async (request, reply) => {
      const body = parseOrThrow(newExShowroomPrice, request.body);
      const principal = request.principal;
      if (!principal) throw new Error("requireRole ran without setting a principal");

      const published = await service.publishExShowroomPrice({
        ...body,
        amount: paise(body.amountPaise),
        createdBy: principal.userId,
      });
      request.log.info(
        { priceId: published.id, variantId: published.variantId, userId: principal.userId },
        "published ex-showroom price",
      );

      return reply.status(201).header("cache-control", "no-store").send({
        id: published.id,
        variantId: published.variantId,
        stateCode: published.stateCode,
        amountPaise: published.amount,
        validFrom: published.validFrom,
        supersededId: published.supersededId,
      });
    },
  );
}

function cacheUntilEndOf(date: string, now: Date): string {
  const seconds = Math.min(PUBLIC_CACHE_SECONDS, secondsLeftInIndiaDay(date, now));
  return seconds > 0 ? `public, max-age=${String(seconds)}` : "no-store";
}

function toVariantJson(variant: Variant) {
  return {
    id: variant.id,
    brand: variant.brand,
    model: variant.model,
    name: variant.name,
    displayName: `${variant.brand} ${variant.model} ${variant.name}`,
    fuel: variant.fuel,
    transmission: variant.transmission,
  };
}

function toFairPriceJson(result: FairPrice) {
  return {
    variant: toVariantJson(result.variant),
    location: result.location,
    asOf: result.asOf,
    ownerType: result.ownerType,
    paymentMode: result.paymentMode,
    currency: "INR",
    fixed: {
      lines: result.fixedLines.map((line) => ({
        component: line.component,
        label: line.label,
        amountPaise: line.amount,
        basis: line.basis,
        source: line.source,
        ruleId: line.ruleId,
      })),
      totalPaise: result.fixedTotal,
    },
    insurance: {
      lowPaise: result.insurance.low,
      highPaise: result.insurance.high,
      source: result.insurance.source,
    },
    onRoad: { lowPaise: result.onRoad.low, highPaise: result.onRoad.high },
    disclaimer: DISCLAIMER,
  };
}
