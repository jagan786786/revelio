/**
 * ROUTES:
 *   GET  /v1/showrooms                   public          compare showrooms for a car near a pincode
 *   GET  /v1/showrooms/:showroomId       public          one showroom: contact, hours, current offers
 *   GET  /v1/showrooms/:showroomId/prices  public        its quotes for this buyer, beside fair
 *   GET  /v1/nearby-showrooms            public          every showroom near a pincode
 *   GET  /v1/showroom-offers/:offerId    public          can a quote still be had? (from an alert)
 *   GET  /v1/admin/showroom-offers/:offerId/reviews    offers:review (admin network) + evidence
 *   POST /v1/admin/showroom-offers/:offerId/reviews    offers:review (admin network) decide
 *   POST /v1/admin/showroom-offers       offers:publish  (admin network) record a quote, 10/min
 *   GET  /v1/admin/showroom-offers       offers:publish  (admin network) every quote
 *   POST /v1/admin/showroom-offers/:offerId/correct    offers:publish (admin network)
 *   POST /v1/admin/showroom-offers/:offerId/withdraw   offers:publish (admin network)
 *   POST /v1/admin/imports/showroom-offers             offers:publish (admin network) many at once
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { ShowroomController } from "../controllers/showroom.controller.js";

export function showroomRoutes(
  app: FastifyInstance,
  options: { controller: ShowroomController },
): void {
  const { controller } = options;
  app.get("/v1/showrooms", { config: { access: PUBLIC } }, controller.compare);
  app.get("/v1/showrooms/:showroomId", { config: { access: PUBLIC } }, controller.getShowroom);
  // Prices every car of a showroom, so fewer of these than of one comparison.
  app.get(
    "/v1/showrooms/:showroomId/prices",
    { config: { access: PUBLIC, rateLimit: { max: 60, timeWindow: "1 minute" } } },
    controller.getPrices,
  );
  app.get("/v1/nearby-showrooms", { config: { access: PUBLIC } }, controller.listNearby);

  app.get(
    "/v1/showroom-offers/:offerId",
    { config: { access: PUBLIC } },
    controller.getOfferStatus,
  );

  const access = { permission: "offers:publish", network: "admin" } as const;
  const write = { access, rateLimit: { max: 10, timeWindow: "1 minute" } };
  const offers = "/v1/admin/showroom-offers";
  app.get(offers, { config: { access } }, controller.listOffers);
  app.post(offers, { config: write }, controller.publishOffer);
  const reviewers = { access: { permission: "offers:review", network: "admin" } } as const;
  app.get(`${offers}/:offerId/reviews`, { config: reviewers }, controller.listReviews);
  app.post(
    `${offers}/:offerId/reviews`,
    { config: { ...reviewers, rateLimit: { max: 60, timeWindow: "1 minute" } } },
    controller.reviewOffer,
  );
  app.post(`${offers}/:offerId/correct`, { config: write }, controller.correctOffer);
  // 100 quotes with every line are about 150 KB; other requests stay at the app's small limit.
  app.post(
    "/v1/admin/imports/showroom-offers",
    { config: write, bodyLimit: 512 * 1024 },
    controller.importOffers,
  );
  app.post(`${offers}/:offerId/withdraw`, { config: write }, controller.withdrawOffer);
}
