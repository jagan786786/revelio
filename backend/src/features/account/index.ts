/**
 * FEATURE: account. Who the API says you are, a copy of your data, and closing your account
 * (soft delete: nothing is removed).
 *
 *   routes/ → controllers/ → services/ → repositories/ · models/ (PersonalDataStore and
 *   IdentityProvider ports) · errors/
 */
import { defineFeature } from "../../shared/http/feature.js";
import { AccountController } from "./controllers/account.controller.js";
import { accountRoutes } from "./routes/account.routes.js";
import type { AccountService } from "./services/account.service.js";

export type { IdentityProvider } from "./models/personal-data.model.js";
export {
  AUTHORED_TABLES,
  PERSONAL_DATA_TABLES,
  PostgresPersonalDataStore,
} from "./repositories/personal-data.pg-repository.js";
export { AccountService } from "./services/account.service.js";

export type AccountDependencies = { accountService: AccountService };

export const accountFeature = defineFeature<AccountDependencies>({
  name: "account",
  register: (app, deps) => {
    accountRoutes(app, {
      controller: new AccountController(deps.accountService),
      rateLimitPerMinute: 60,
    });
  },
});
