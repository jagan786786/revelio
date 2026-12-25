/**
 * ROUTES:
 *   POST /v1/ownership-estimates   public   what a car costs over five years
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { OwnershipCostController } from "../controllers/ownership-cost.controller.js";

export function ownershipCostRoutes(
  app: FastifyInstance,
  controller: OwnershipCostController,
): void {
  app.post("/v1/ownership-estimates", { config: { access: PUBLIC } }, controller.estimate);
}
