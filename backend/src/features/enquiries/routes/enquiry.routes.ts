/**
 * ROUTES:
 *   POST /v1/enquiries    enquiries:create, 10/min (Idempotency-Key required)
 *   GET  /v1/enquiries    enquiries:read-own (only the caller's own)
 *   GET   /v1/admin/enquiries               enquiries:manage (admin network) the inbox
 *   GET   /v1/admin/enquiries/:enquiryId    enquiries:manage (admin network) notes and history
 *   PATCH /v1/admin/enquiries/:enquiryId    enquiries:manage (admin network) move it on
 *   POST  /v1/admin/enquiries/:enquiryId/notes  enquiries:manage (admin network) add a note
 */
import type { FastifyInstance } from "fastify";
import type { EnquiryController } from "../controllers/enquiry.controller.js";

export function enquiryRoutes(
  app: FastifyInstance,
  options: { controller: EnquiryController },
): void {
  const { controller } = options;
  app.post(
    "/v1/enquiries",
    {
      config: {
        access: { permission: "enquiries:create" },
        rateLimit: { max: 10, timeWindow: "1 minute" },
      },
    },
    controller.create,
  );
  app.get(
    "/v1/enquiries",
    { config: { access: { permission: "enquiries:read-own" } } },
    controller.listMine,
  );
  const inbox = { access: { permission: "enquiries:manage", network: "admin" } } as const;
  app.get("/v1/admin/enquiries", { config: inbox }, controller.listInbox);
  const write = { ...inbox, rateLimit: { max: 60, timeWindow: "1 minute" } };
  const one = "/v1/admin/enquiries/:enquiryId";
  app.get(one, { config: inbox }, controller.getDetail);
  app.patch(one, { config: write }, controller.changeStatus);
  app.post(`${one}/contact`, { config: write }, controller.viewContact);
  app.post(`${one}/notes`, { config: write }, controller.addNote);
}
