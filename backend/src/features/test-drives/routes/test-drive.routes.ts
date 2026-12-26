/**
 * ROUTES.
 * The buyer (test-drives:own, their own only):
 *   GET   /v1/test-drive-slots              free times near a pincode, by showroom
 *   GET   /v1/test-drives                   mine
 *   POST  /v1/test-drives                   take a time (Idempotency-Key), 10/min; 409 if it's gone
 *   GET   /v1/test-drives/:testDriveId/slots  other free times at the same showroom
 *   PATCH /v1/test-drives/:testDriveId      cancel or move it, 20/min; 409 keeps the old time
 * The branch (test-drives:manage, and someone who works there):
 *   GET    /v1/dealer/branches/:branchId/demo-cars              manager
 *   POST   /v1/dealer/branches/:branchId/demo-cars              manager
 *   DELETE /v1/dealer/branches/:branchId/demo-cars/:demoCarId   manager
 *   POST   /v1/dealer/branches/:branchId/slots                  manager
 *   DELETE /v1/dealer/branches/:branchId/slots/:slotId          manager
 *   GET    /v1/dealer/branches/:branchId/appointments           an agent: only their own
 *   PATCH  /v1/dealer/test-drives/:testDriveId                  cancel, done, no-show
 *   POST   /v1/dealer/test-drives/:testDriveId/contact          the buyer's number (logged)
 *   PUT    /v1/dealer/test-drives/:testDriveId/assignee         manager
 */
import type { FastifyInstance } from "fastify";
import type { TestDriveController } from "../controllers/test-drive.controller.js";

const OWN = { access: { permission: "test-drives:own" } } as const;
const MANAGE = { access: { permission: "test-drives:manage" } } as const;
const perMinute = (max: number) => ({ rateLimit: { max, timeWindow: "1 minute" } });

export function testDriveRoutes(
  app: FastifyInstance,
  { controller }: { controller: TestDriveController },
): void {
  const mine = "/v1/test-drives";
  app.get("/v1/test-drive-slots", { config: OWN }, controller.openSlots);
  app.get(mine, { config: OWN }, controller.listMine);
  app.post(mine, { config: { ...OWN, ...perMinute(10) } }, controller.book);
  app.get(`${mine}/:testDriveId/slots`, { config: OWN }, controller.otherSlots);
  app.patch(`${mine}/:testDriveId`, { config: { ...OWN, ...perMinute(20) } }, controller.change);

  const branch = "/v1/dealer/branches/:branchId";
  const write = { config: { ...MANAGE, ...perMinute(60) } };
  app.get(`${branch}/demo-cars`, { config: MANAGE }, controller.demoCars);
  app.post(`${branch}/demo-cars`, write, controller.addDemoCar);
  app.delete(`${branch}/demo-cars/:demoCarId`, write, controller.withdrawDemoCar);
  app.post(`${branch}/slots`, write, controller.addSlots);
  app.delete(`${branch}/slots/:slotId`, write, controller.withdrawSlot);
  app.get(`${branch}/appointments`, { config: MANAGE }, controller.appointments);

  const one = "/v1/dealer/test-drives/:testDriveId";
  app.patch(one, write, controller.changeByBranch);
  app.post(`${one}/contact`, write, controller.viewContact);
  app.put(`${one}/assignee`, write, controller.assign);
}
