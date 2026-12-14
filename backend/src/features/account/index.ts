/**
 * FEATURE: account. GET /v1/me.
 */
import type { TokenVerifier } from "../../shared/auth/token-verifier.js";
import { defineFeature } from "../../shared/http/feature.js";
import { AccountController } from "./controllers/account.controller.js";
import { accountRoutes } from "./routes/account.routes.js";

export type AccountDependencies = { verifier: TokenVerifier | null };

export const accountFeature = defineFeature<AccountDependencies>({
  name: "account",
  register: (app, deps) => {
    accountRoutes(app, {
      controller: new AccountController(),
      verifier: deps.verifier,
      rateLimitPerMinute: 60,
    });
  },
});
