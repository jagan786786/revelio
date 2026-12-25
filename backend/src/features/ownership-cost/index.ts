/** FEATURE: ownership-cost. What a car costs over five years. Pure arithmetic: no database. */
import { defineFeature } from "../../shared/http/feature.js";
import { OwnershipCostController } from "./controllers/ownership-cost.controller.js";
import { ownershipCostRoutes } from "./routes/ownership-cost.routes.js";

export const ownershipCostFeature = defineFeature<object>({
  name: "ownership-cost",
  register: (app) => {
    ownershipCostRoutes(app, new OwnershipCostController());
  },
});
