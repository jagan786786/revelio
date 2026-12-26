/**
 * FEATURE: dealers. Who a dealer is, which showrooms are theirs, who works there, and an
 * administrator's say in it. Stock, quote requests, leads and test drives are features of their own.
 */
import { defineFeature } from "../../shared/http/feature.js";
import { DealerController } from "./controllers/dealer.controller.js";
import { dealerRoutes } from "./routes/dealer.routes.js";
import type { DealerService } from "./services/dealer.service.js";

export { branchDecidedEvent, dealerDecidedEvent } from "./dto/dealer.request.js";
export { BRANCH_DECIDED, DEALER_DECIDED } from "./models/dealer.model.js";
export { PostgresDealerRepository } from "./repositories/dealer.pg-repository.js";
export { DealerService } from "./services/dealer.service.js";

export type DealerDependencies = { dealerService: DealerService };

export const dealerFeature = defineFeature<DealerDependencies>({
  name: "dealers",
  register: (app, { dealerService }) => {
    dealerRoutes(app, { controller: new DealerController(dealerService) });
  },
});
