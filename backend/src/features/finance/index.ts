/** FEATURE: finance. What a car loan costs. Pure arithmetic: no database. */
import { defineFeature } from "../../shared/http/feature.js";
import { LoanController } from "./controllers/loan.controller.js";
import { loanRoutes } from "./routes/loan.routes.js";

export const financeFeature = defineFeature<object>({
  name: "finance",
  register: (app) => {
    loanRoutes(app, new LoanController());
  },
});
