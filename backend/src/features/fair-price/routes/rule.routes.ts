/**
 * ROUTES (public one first; the rest rules:manage, admin network only):
 *   GET  /v1/tax-rules                        today's rules for a state, for buyers to read
 *   POST /v1/admin/tax-rules                  a rule for a new case (a slab, a waiver)
 *   POST /v1/admin/states                     open a state
 *   GET  /v1/admin/tax-rules                  rules and insurance ranges, now and coming
 *   POST /v1/admin/tax-rules/:id/preview      what a change would do to buyers' prices
 *   POST /v1/admin/tax-rules/:id/replace      a new version from a date
 *   POST /v1/admin/tax-rules/:id/undo         take the latest version back
 *   POST /v1/admin/insurance-bands            a new range from a date
 *   POST /v1/admin/insurance-bands/:id/undo   take the latest range back
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { RuleController } from "../controllers/rule.controller.js";

const ACCESS = { access: { permission: "rules:manage", network: "admin" } } as const;
const WRITE = { ...ACCESS, rateLimit: { max: 20, timeWindow: "1 minute" } };

export function ruleRoutes(app: FastifyInstance, controller: RuleController): void {
  app.get("/v1/tax-rules", { config: { access: PUBLIC } }, controller.inForce);
  app.post("/v1/admin/tax-rules", { config: WRITE }, controller.addRule);
  app.post("/v1/admin/states", { config: WRITE }, controller.addState);
  app.get("/v1/admin/tax-rules", { config: ACCESS }, controller.list);
  app.post("/v1/admin/tax-rules/:id/preview", { config: WRITE }, controller.preview);
  app.post("/v1/admin/tax-rules/:id/replace", { config: WRITE }, controller.replaceRule);
  app.post("/v1/admin/tax-rules/:id/undo", { config: WRITE }, controller.undoRule);
  app.post("/v1/admin/insurance-bands", { config: WRITE }, controller.replaceInsurance);
  app.post("/v1/admin/insurance-bands/:id/undo", { config: WRITE }, controller.undoInsurance);
}
