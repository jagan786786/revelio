/**
 * FEATURE: catalogue. Admins add and edit showrooms and add the cars we price.
 *
 *   routes/ → controllers/ → services/ → repositories/ · dto/ · models/ · errors/
 */
import { defineFeature } from "../../shared/http/feature.js";
import { CatalogueController } from "./controllers/catalogue.controller.js";
import { catalogueRoutes } from "./routes/catalogue.routes.js";
import type { CatalogueImporter } from "./repositories/catalogue-import.repository.js";
import type { AreaRepository } from "./repositories/area.repository.js";
import type { ShowroomEmailCheckService } from "./services/showroom-email-check.service.js";
import type { CatalogueService } from "./services/catalogue.service.js";

export { PostgresCatalogueImporter } from "./repositories/catalogue-import.pg-repository.js";
export { PostgresAreaRepository } from "./repositories/area.pg-repository.js";
export { PostgresCatalogueRepository } from "./repositories/catalogue.pg-repository.js";
export { PostgresShowroomEmailCheckRepository } from "./repositories/showroom-email-check.pg-repository.js";
export { ShowroomEmailCheckService } from "./services/showroom-email-check.service.js";
export { CatalogueService } from "./services/catalogue.service.js";

export type CatalogueDependencies = {
  catalogueService: CatalogueService;
  areaRepository: AreaRepository;
  catalogueImporter: CatalogueImporter;
  showroomEmailCheck: ShowroomEmailCheckService;
};

export const catalogueFeature = defineFeature<CatalogueDependencies>({
  name: "catalogue",
  register: (app, deps) => {
    catalogueRoutes(app, {
      controller: new CatalogueController(
        deps.catalogueService,
        deps.areaRepository,
        deps.catalogueImporter,
        deps.showroomEmailCheck,
      ),
    });
  },
});
