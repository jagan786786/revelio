/**
 * ROUTES: GET /healthz, GET /readyz.
 * Not rate limited: the load balancer calls them constantly.
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { HealthController } from "../controllers/health.controller.js";

export function healthRoutes(app: FastifyInstance, controller: HealthController): void {
  const noLimit = { config: { access: PUBLIC, rateLimit: false as const } };
  app.get("/healthz", noLimit, controller.live);
  app.get("/readyz", noLimit, controller.ready);
}
