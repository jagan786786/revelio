import type { FastifyInstance } from "fastify";
import type { ActivityController } from "../controllers/activity.controller.js";

const ACCESS = { permission: "activity:read", network: "admin" } as const;

export function activityRoutes(app: FastifyInstance, controller: ActivityController) {
  app.get("/v1/admin/activity", { config: { access: ACCESS } }, controller.list);
}
