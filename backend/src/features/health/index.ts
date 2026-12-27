/**
 * FEATURE: health. GET /healthz, GET /readyz, GET /metrics.
 */
import { defineFeature } from "../../shared/http/feature.js";
import { HealthController } from "./controllers/health.controller.js";
import { MetricsController, type MetricsSource } from "./controllers/metrics.controller.js";
import { healthRoutes } from "./routes/health.routes.js";

export type HealthDependencies = {
  checkDatabase: () => Promise<void>;
  /** For a worker: does it get anything done? */
  isWorking?: () => boolean;
  metricsSource: MetricsSource;
};

export const healthFeature = defineFeature<HealthDependencies>({
  name: "health",
  register: (app, deps) => {
    healthRoutes(app, {
      health: new HealthController(deps.checkDatabase, deps.isWorking),
      metrics: new MetricsController(deps.metricsSource),
    });
  },
});
