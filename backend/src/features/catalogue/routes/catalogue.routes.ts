/**
 * ROUTES (all catalogue:manage, admin network only):
 *   GET  /v1/admin/showrooms               every showroom, active or not
 *   POST /v1/admin/showrooms               add a showroom
 *   PUT  /v1/admin/showrooms/:showroomId   edit (or deactivate) a showroom
 *   POST /v1/admin/variants                add a car we can price
 */
import type { FastifyInstance } from "fastify";
import type { CatalogueController } from "../controllers/catalogue.controller.js";

const ADMIN = { access: { permission: "catalogue:manage", network: "admin" } } as const;
const WRITE = { ...ADMIN, rateLimit: { max: 30, timeWindow: "1 minute" } } as const;

export function catalogueRoutes(
  app: FastifyInstance,
  options: { controller: CatalogueController },
): void {
  const { controller } = options;
  app.get("/v1/admin/showrooms", { config: ADMIN }, controller.listShowrooms);
  app.post("/v1/admin/showrooms", { config: WRITE }, controller.createShowroom);
  app.put("/v1/admin/showrooms/:showroomId", { config: WRITE }, controller.replaceShowroom);
  app.post("/v1/admin/variants", { config: WRITE }, controller.createVariant);
}
