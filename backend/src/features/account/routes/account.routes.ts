/**
 * ROUTES: GET /v1/me (signed-in user).
 */
import type { FastifyInstance } from "fastify";
import type { TokenVerifier } from "../../../shared/auth/token-verifier.js";
import { requireUser } from "../../../shared/middleware/auth.js";
import type { AccountController } from "../controllers/account.controller.js";

export type AccountRouteOptions = {
  controller: AccountController;
  /** `null` when Clerk isn't configured. */
  verifier: TokenVerifier | null;
  rateLimitPerMinute: number;
};

export function accountRoutes(app: FastifyInstance, options: AccountRouteOptions): void {
  const { controller, verifier } = options;

  if (verifier === null) {
    app.get("/v1/me", controller.authUnavailable);
    return;
  }

  app.get(
    "/v1/me",
    {
      preHandler: requireUser(verifier),
      config: { rateLimit: { max: options.rateLimitPerMinute, timeWindow: "1 minute" } },
    },
    controller.me,
  );
}
