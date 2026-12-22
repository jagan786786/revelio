/**
 * ROUTES:
 *   GET    /v1/me         account:read-own     who the API says I am, and my permissions
 *   GET    /v1/me/data    account:read-own     a copy of everything held about me, 5/min
 *   DELETE /v1/me         account:delete-own   close my account (soft delete + lock), 3/min
 */
import type { FastifyInstance } from "fastify";
import type { AccountController } from "../controllers/account.controller.js";

export type AccountRouteOptions = { controller: AccountController; rateLimitPerMinute: number };

export function accountRoutes(app: FastifyInstance, options: AccountRouteOptions): void {
  const { controller } = options;
  app.get(
    "/v1/me",
    {
      config: {
        access: { permission: "account:read-own" },
        rateLimit: { max: options.rateLimitPerMinute, timeWindow: "1 minute" },
      },
    },
    controller.me,
  );
  app.get(
    "/v1/me/data",
    {
      config: {
        access: { permission: "account:read-own" },
        rateLimit: { max: 5, timeWindow: "1 minute" },
      },
    },
    controller.exportData,
  );
  app.delete(
    "/v1/me",
    {
      config: {
        // A closed account may close again: a retry after the sign-in lock failed.
        access: { permission: "account:delete-own", allowClosedAccount: true },
        rateLimit: { max: 3, timeWindow: "1 minute" },
      },
    },
    controller.closeAccount,
  );
}
