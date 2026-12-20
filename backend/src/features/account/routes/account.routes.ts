/**
 * ROUTES: GET /v1/me (account:read-own).
 */
import type { FastifyInstance } from "fastify";
import type { AccountController } from "../controllers/account.controller.js";

export type AccountRouteOptions = { controller: AccountController; rateLimitPerMinute: number };

export function accountRoutes(app: FastifyInstance, options: AccountRouteOptions): void {
  app.get(
    "/v1/me",
    {
      config: {
        access: { permission: "account:read-own" },
        rateLimit: { max: options.rateLimitPerMinute, timeWindow: "1 minute" },
      },
    },
    options.controller.me,
  );
}
