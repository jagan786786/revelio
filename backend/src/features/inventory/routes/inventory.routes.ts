/**
 * ROUTES (inventory:write, and a manager or the owner of that branch):
 *   GET /v1/dealer/branches/:branchId/inventory              every car it can sell, with its stock
 *   PUT /v1/dealer/branches/:branchId/inventory/:variantId   count one car, 120/min
 */
import type { FastifyInstance } from "fastify";
import type { InventoryController } from "../controllers/inventory.controller.js";

const STOCK = { access: { permission: "inventory:write" } } as const;

export function inventoryRoutes(
  app: FastifyInstance,
  { controller }: { controller: InventoryController },
): void {
  const all = "/v1/dealer/branches/:branchId/inventory";
  app.get(all, { config: STOCK }, controller.list);
  app.put(
    `${all}/:variantId`,
    { config: { ...STOCK, rateLimit: { max: 120, timeWindow: "1 minute" } } },
    controller.save,
  );
}
