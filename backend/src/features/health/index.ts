/**
 * FEATURE: health. GET /healthz, GET /readyz.
 */
import { defineFeature } from "../../shared/http/feature.js";
import { HealthController } from "./controllers/health.controller.js";
import { healthRoutes } from "./routes/health.routes.js";

export type HealthDependencies = { checkDatabase: () => Promise<void> };

export const healthFeature = defineFeature<HealthDependencies>({
  name: "health",
  register: (app, deps) => {
    healthRoutes(app, new HealthController(deps.checkDatabase));
  },
});
