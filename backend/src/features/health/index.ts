/**
 * FEATURE: health. GET /healthz, GET /readyz, GET /metrics.
 */
import { defineFeature } from "../../shared/http/feature.js";
import { HealthController } from "./controllers/health.controller.js";
import { MetricsController, type MetricsSource } from "./controllers/metrics.controller.js";
import { healthRoutes } from "./routes/health.routes.js";

export type HealthDependencies = {
  checkDatabase: () => Promise<void>;
  metricsSource: MetricsSource;
};

export const healthFeature = defineFeature<HealthDependencies>({
  name: "health",
  register: (app, deps) => {
    healthRoutes(app, {
      health: new HealthController(deps.checkDatabase),
      metrics: new MetricsController(deps.metricsSource),
    });
  },
});
