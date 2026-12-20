/**
 * FEATURE: account. GET /v1/me.
 */
import { defineFeature } from "../../shared/http/feature.js";
import { AccountController } from "./controllers/account.controller.js";
import { accountRoutes } from "./routes/account.routes.js";

/** The account feature needs nothing from the container (Clerk is checked by access control). */
export type AccountDependencies = object;

export const accountFeature = defineFeature<AccountDependencies>({
  name: "account",
  register: (app) => {
    accountRoutes(app, {
      controller: new AccountController(),
      rateLimitPerMinute: 60,
    });
  },
});
