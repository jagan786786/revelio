/** FEATURE: inventory. What a dealer's branch has in stock, and when somebody last looked. */
import { defineFeature } from "../../shared/http/feature.js";
import type { Clock } from "../../shared/utils/time.js";
import { InventoryController } from "./controllers/inventory.controller.js";
import { inventoryRoutes } from "./routes/inventory.routes.js";
import type { InventoryService } from "./services/inventory.service.js";

export { PostgresInventoryRepository } from "./repositories/inventory.pg-repository.js";
export { InventoryService } from "./services/inventory.service.js";

export type InventoryDependencies = { inventoryService: InventoryService; clock: Clock };

export const inventoryFeature = defineFeature<InventoryDependencies>({
  name: "inventory",
  register: (app, { inventoryService, clock }) => {
    inventoryRoutes(app, { controller: new InventoryController(inventoryService, clock) });
  },
});
