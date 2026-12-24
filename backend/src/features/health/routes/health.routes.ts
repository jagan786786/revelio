/**
 * ROUTES: GET /healthz, GET /readyz, GET /metrics (its own token).
 * Not rate limited: the load balancer calls them constantly.
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { MetricsController } from "../controllers/metrics.controller.js";
import type { HealthController } from "../controllers/health.controller.js";

export function healthRoutes(
  app: FastifyInstance,
  { health, metrics }: { health: HealthController; metrics: MetricsController },
): void {
  const noLimit = { config: { access: PUBLIC, rateLimit: false as const } };
  app.get("/healthz", noLimit, health.live);
  app.get("/readyz", noLimit, health.ready);
  app.get("/metrics", noLimit, metrics.read);
}
