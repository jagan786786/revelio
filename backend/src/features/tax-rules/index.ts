import { defineFeature } from "../../shared/http/feature.js";
import { RuleController } from "./controllers/rule.controller.js";
import { ruleRoutes } from "./routes/rule.routes.js";
import type { RuleService } from "./services/rule.service.js";
export { RuleService } from "./services/rule.service.js";
export { PostgresRuleRepository } from "./repositories/rule.pg-repository.js";

export type TaxRulesDependencies = { ruleService: RuleService };
export const taxRulesFeature = defineFeature<TaxRulesDependencies>({
  name: "tax-rules",
  register(app, deps) {
    ruleRoutes(app, new RuleController(deps.ruleService));
  },
});
