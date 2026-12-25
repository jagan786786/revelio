/**
 * ROUTES:
 *   POST /v1/loan-estimates   public   monthly instalment and total interest of a car loan
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { LoanController } from "../controllers/loan.controller.js";

export function loanRoutes(app: FastifyInstance, controller: LoanController): void {
  app.post("/v1/loan-estimates", { config: { access: PUBLIC } }, controller.estimate);
}
