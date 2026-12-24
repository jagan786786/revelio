/**
 * FEATURE: overview. The admin home page: what needs attention now (overview:read, admin
 * network). Read-only.
 */
import { defineFeature } from "../../shared/http/feature.js";
import { OverviewController } from "./controllers/overview.controller.js";
import { overviewRoutes } from "./routes/overview.routes.js";
import type { OverviewService } from "./services/overview.service.js";
export { OverviewService } from "./services/overview.service.js";
export { PostgresOverviewRepository } from "./repositories/overview.pg-repository.js";

export type OverviewDependencies = { overviewService: OverviewService };
export const overviewFeature = defineFeature<OverviewDependencies>({
  name: "overview",
  register(app, { overviewService }) {
    overviewRoutes(app, new OverviewController(overviewService));
  },
});
