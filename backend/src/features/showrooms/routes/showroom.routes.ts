/**
 * ROUTES:
 *   GET  /v1/showrooms                   public   compare showrooms for a car near a pincode
 *   GET  /v1/showrooms/:showroomId       public   one showroom: contact, hours, current offers
 *   POST /v1/admin/showroom-offers       admin    record a showroom's new quote, 10/min
 */
import type { FastifyInstance } from "fastify";
import type { TokenVerifier } from "../../../shared/auth/token-verifier.js";
import { requireRole } from "../../../shared/middleware/auth.js";
import type { ShowroomController } from "../controllers/showroom.controller.js";

export function showroomRoutes(
  app: FastifyInstance,
  options: { controller: ShowroomController; verifier: TokenVerifier | null },
): void {
  const { controller, verifier } = options;
  app.get("/v1/showrooms", controller.compare);
  app.get("/v1/showrooms/:showroomId", controller.getShowroom);
  if (verifier === null) return; // admin routes need sign-in
  app.post(
    "/v1/admin/showroom-offers",
    {
      preHandler: requireRole(verifier, "admin"),
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
    },
    controller.publishOffer,
  );
}
