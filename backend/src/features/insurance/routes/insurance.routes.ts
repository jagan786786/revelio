import type { FastifyInstance } from "fastify";
import type { InsuranceController } from "../controllers/insurance.controller.js";

const ACCESS = { access: { permission: "rules:manage", network: "admin" } } as const;
const WRITE = { ...ACCESS, rateLimit: { max: 20, timeWindow: "1 minute" } };

export function insuranceRoutes(app: FastifyInstance, controller: InsuranceController): void {
  app.post("/v1/admin/insurance-bands", { config: WRITE }, controller.replaceInsurance);
  app.post("/v1/admin/insurance-bands/:id/undo", { config: WRITE }, controller.undoInsurance);
}
