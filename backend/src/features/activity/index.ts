/**
 * FEATURE: activity. The log of what admins changed (activity:read, admin network).
 * Read-only: each feature records its own changes with `recordActivity()` (shared/activity).
 */
import { defineFeature } from "../../shared/http/feature.js";
import { ActivityController } from "./controllers/activity.controller.js";
import { activityRoutes } from "./routes/activity.routes.js";
import type { ActivityService } from "./services/activity.service.js";
export { ActivityService } from "./services/activity.service.js";
export type { ActivityRepository } from "./repositories/activity.repository.js";
export { PostgresActivityRepository } from "./repositories/activity.pg-repository.js";

export type ActivityDependencies = { activityService: ActivityService };
export const activityFeature = defineFeature<ActivityDependencies>({
  name: "activity",
  register(app, { activityService }) {
    activityRoutes(app, new ActivityController(activityService));
  },
});
