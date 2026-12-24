import { defineFeature } from "../../shared/http/feature.js";
import { InsuranceController } from "./controllers/insurance.controller.js";
import { insuranceRoutes } from "./routes/insurance.routes.js";
import type { InsuranceService } from "./services/insurance.service.js";
export { InsuranceService } from "./services/insurance.service.js";
export { PostgresInsuranceRepository } from "./repositories/insurance.pg-repository.js";

export type InsuranceDependencies = { insuranceService: InsuranceService };
export const insuranceFeature = defineFeature<InsuranceDependencies>({
  name: "insurance",
  register(app, deps) {
    insuranceRoutes(app, new InsuranceController(deps.insuranceService));
  },
});
