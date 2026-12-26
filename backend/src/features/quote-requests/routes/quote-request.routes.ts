/**
 * ROUTES.
 * The buyer (quote-requests:own, their own only):
 *   GET  /v1/quote-requests/branches              showrooms that can be asked
 *   POST /v1/quote-requests                       ask up to five (Idempotency-Key), 10/min
 *   GET  /v1/quote-requests                       mine, a page at a time
 *   GET  /v1/quote-requests/:requestId            one, with every price
 *   POST /v1/quote-requests/:requestId/cancel
 *   POST /v1/quote-requests/:requestId/select     choose: consent, and one enquiry, 10/min
 * A showroom (quote-requests:respond, and someone who works at that branch). `:requestId` is the id of
 * the showroom's own thread here, not the buyer's:
 *   GET  /v1/dealer/branches/:branchId/requests
 *   GET  /v1/dealer/requests/:requestId
 *   POST /v1/dealer/requests/:requestId/responses a price, or the next version of it, 30/min
 *   PUT  /v1/dealer/requests/:requestId/assignee  manager: who handles it
 */
import type { FastifyInstance } from "fastify";
import type { QuoteRequestController } from "../controllers/quote-request.controller.js";

const OWN = { access: { permission: "quote-requests:own" } } as const;
const DEALER = { access: { permission: "quote-requests:respond" } } as const;
const perMinute = (max: number) => ({ rateLimit: { max, timeWindow: "1 minute" } });

export function quoteRequestRoutes(
  app: FastifyInstance,
  { controller }: { controller: QuoteRequestController },
): void {
  const mine = "/v1/quote-requests";
  app.get(`${mine}/branches`, { config: OWN }, controller.findBranches);
  app.post(mine, { config: { ...OWN, ...perMinute(10) } }, controller.ask);
  app.get(mine, { config: OWN }, controller.listMine);
  app.get(`${mine}/:requestId`, { config: OWN }, controller.getMine);
  app.post(
    `${mine}/:requestId/cancel`,
    { config: { ...OWN, ...perMinute(30) } },
    controller.cancel,
  );
  app.post(
    `${mine}/:requestId/select`,
    { config: { ...OWN, ...perMinute(10) } },
    controller.select,
  );

  const one = "/v1/dealer/requests/:requestId";
  const write = { config: { ...DEALER, ...perMinute(30) } };
  app.get("/v1/dealer/branches/:branchId/requests", { config: DEALER }, controller.listForBranch);
  app.get(one, { config: DEALER }, controller.getForDealer);
  app.post(`${one}/responses`, write, controller.respond);
  app.put(`${one}/assignee`, write, controller.assign);
}
