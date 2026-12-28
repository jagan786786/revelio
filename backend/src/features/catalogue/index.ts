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
import type { ContactCheckService } from "./services/contact-check.service.js";
import type { CarPhotoService } from "./services/car-photo.service.js";
import type { CatalogueService } from "./services/catalogue.service.js";

export { PostgresCatalogueImporter } from "./repositories/catalogue-import.pg-repository.js";
export { PostgresAreaRepository } from "./repositories/area.pg-repository.js";
export { PostgresCatalogueRepository } from "./repositories/catalogue.pg-repository.js";
export { PostgresContactCheckRepository } from "./repositories/contact-check.pg-repository.js";
export { ContactCheckService } from "./services/contact-check.service.js";
export { PostgresCarPhotoRepository } from "./repositories/car-photo.pg-repository.js";
export { CarPhotoService } from "./services/car-photo.service.js";
export { CatalogueService } from "./services/catalogue.service.js";

export type CatalogueDependencies = {
  catalogueService: CatalogueService;
  areaRepository: AreaRepository;
  catalogueImporter: CatalogueImporter;
  contactCheck: ContactCheckService;
  carPhotos: CarPhotoService;
};

export const catalogueFeature = defineFeature<CatalogueDependencies>({
  name: "catalogue",
  register: (app, deps) => {
    catalogueRoutes(app, {
      controller: new CatalogueController(
        deps.catalogueService,
        deps.areaRepository,
        deps.catalogueImporter,
        deps.contactCheck,
        deps.carPhotos,
      ),
    });
  },
});
