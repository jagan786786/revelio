/**
 * ROUTES: POST /v1/app-errors    public, 10/min. Public because the sign-in page can break too; so
 * anyone can send one, and a report is a hint, never proof.
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { AppErrorController } from "../controllers/app-error.controller.js";

export function appErrorRoutes(
  app: FastifyInstance,
  { controller }: { controller: AppErrorController },
): void {
  const config = { access: PUBLIC, rateLimit: { max: 10, timeWindow: "1 minute" } };
  app.post("/v1/app-errors", { config }, controller.report);
}
