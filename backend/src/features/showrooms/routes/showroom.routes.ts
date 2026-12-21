/**
 * ROUTES:
 *   GET  /v1/showrooms                   public          compare showrooms for a car near a pincode
 *   GET  /v1/showrooms/:showroomId       public          one showroom: contact, hours, current offers
 *   GET  /v1/admin/showrooms             offers:publish  (admin network) every active showroom
 *   POST /v1/admin/showroom-offers       offers:publish  (admin network) record a quote, 10/min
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
  app.get(
    "/v1/admin/showrooms",
    { config: { access: { permission: "offers:publish", network: "admin" } } },
    controller.listShowrooms,
  );
  app.post(
    "/v1/admin/showroom-offers",
    {
      config: {
        access: { permission: "offers:publish", network: "admin" },
        rateLimit: { max: 10, timeWindow: "1 minute" },
      },
    },
    controller.publishOffer,
  );
}
