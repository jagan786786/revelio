import type { FastifyInstance } from "fastify";
import type { OverviewController } from "../controllers/overview.controller.js";

export function overviewRoutes(app: FastifyInstance, controller: OverviewController) {
  app.get(
    "/v1/admin/overview",
    { config: { access: { permission: "overview:read", network: "admin" } } },
    controller.get,
  );
}
