/**
 * FEATURE: showrooms. Where to buy a car near you, what each showroom quotes, why one is
 * cheaper or better value than another, and how to reach it.
 *
 *   routes/ → controllers/ → services/ → engine/ (offer evaluator with reason rules,
 *   ranking strategies) · repositories/ (interface + Postgres) · dto/ · models/ (types and
 *   the FairPriceSource and LineAuditor ports) · errors/
 *
 * Other code imports this feature only through this file.
 */
import { defineFeature } from "../../shared/http/feature.js";
import type { Clock } from "../../shared/utils/time.js";
import { ShowroomController } from "./controllers/showroom.controller.js";
import { showroomRoutes } from "./routes/showroom.routes.js";
import type { OfferRecordService } from "./services/offer-record.service.js";
import type { OfferReviewService } from "./services/offer-review.service.js";
import type { ShowroomUseCases } from "./services/showroom.service.js";

export { offerPublishedEvent } from "./dto/showroom.request.js";
export { OFFER_PUBLISHED } from "./models/showroom.model.js";
export type {
  FairPriceSource as ShowroomFairPriceSource,
  LineAudit,
  LineAuditor,
  OfferCharge,
  ShowroomContact,
} from "./models/showroom.model.js";
export { missingCharges } from "./engine/offer-evaluator.js";
export { offerMarketSource } from "./repositories/offer-market-source.js";
export { PostgresOfferRecordRepository } from "./repositories/offer-record.pg-repository.js";
export { OfferEntryCheck } from "./services/offer-entry-check.js";
export { OfferRecordService } from "./services/offer-record.service.js";
export { PostgresOfferReviewRepository } from "./repositories/offer-review.pg-repository.js";
export { OfferReviewService } from "./services/offer-review.service.js";
export { PostgresShowroomRepository } from "./repositories/showroom.pg-repository.js";
export { ShowroomService, type ShowroomUseCases } from "./services/showroom.service.js";

export type ShowroomDependencies = {
  showroomService: ShowroomUseCases;
  offerRecordService: OfferRecordService;
  offerReviewService: OfferReviewService;
  clock?: Clock | undefined;
};

export const showroomFeature = defineFeature<ShowroomDependencies>({
  name: "showrooms",
  register: (app, deps) => {
    showroomRoutes(app, {
      controller: new ShowroomController(
        deps.showroomService,
        deps.offerRecordService,
        deps.offerReviewService,
        deps.clock,
      ),
    });
  },
});
