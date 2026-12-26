/**
 * ROUTES:
 *   POST /v1/enquiries    enquiries:create, 10/min (Idempotency-Key required)
 *   GET  /v1/enquiries    enquiries:read-own (only the caller's own)
 *   POST /v1/enquiries/:enquiryId/purchase  enquiries:create (own) did I buy it there, 20/min
 *   GET   /v1/admin/enquiries               enquiries:manage (admin network) the inbox
 *   GET   /v1/admin/enquiries/:enquiryId    enquiries:manage (admin network) notes and history
 *   PATCH /v1/admin/enquiries/:enquiryId    enquiries:manage (admin network) move it on
 *   POST  /v1/admin/enquiries/:enquiryId/contact  enquiries:manage (admin network) the buyer's number
 *   POST  /v1/admin/enquiries/:enquiryId/whatsapp-message  enquiries:manage (admin network) write it
 *   POST  /v1/admin/enquiries/:enquiryId/notes  enquiries:manage (admin network) add a note
 *   POST  /v1/webhooks/brevo               the email provider, by its token
 * For the people of a dealer's branch (leads:handle, and their membership):
 *   GET  /v1/dealer/branches/:branchId/leads         enquiries to this showroom, no numbers
 *   GET  /v1/dealer/branches/:branchId/leads/export  manager: the same as CSV (logged), 5/min
 *   GET  /v1/dealer/leads/:enquiryId                 one
 *   POST /v1/dealer/leads/:enquiryId/contact         the buyer's number; who asked is logged
 *   POST /v1/dealer/leads/:enquiryId/progress        got in touch, or sold it
 *   PUT  /v1/dealer/leads/:enquiryId/assignee        manager: who handles it
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { EmailReportController } from "../controllers/email-report.controller.js";
import type { LeadController } from "../controllers/lead.controller.js";
import type { EnquiryController } from "../controllers/enquiry.controller.js";

export function enquiryRoutes(
  app: FastifyInstance,
  options: {
    controller: EnquiryController;
    leads: LeadController;
    emailReports: EmailReportController;
  },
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
  app.post(
    "/v1/enquiries/:enquiryId/purchase",
    {
      config: {
        access: { permission: "enquiries:create" },
        rateLimit: { max: 20, timeWindow: "1 minute" },
      },
    },
    controller.answerPurchase,
  );
  const inbox = { access: { permission: "enquiries:manage", network: "admin" } } as const;
  app.get("/v1/admin/enquiries", { config: inbox }, controller.listInbox);
  const write = { ...inbox, rateLimit: { max: 60, timeWindow: "1 minute" } };
  const one = "/v1/admin/enquiries/:enquiryId";
  app.get(one, { config: inbox }, controller.getDetail);
  app.patch(one, { config: write }, controller.changeStatus);
  app.post(`${one}/contact`, { config: write }, controller.viewContact);
  app.post(`${one}/whatsapp-message`, { config: write }, controller.writeWhatsApp);
  app.post(`${one}/notes`, { config: write }, controller.addNote);

  const { leads } = options;
  const work = { access: { permission: "leads:handle" } } as const;
  const change = { config: { ...work, rateLimit: { max: 60, timeWindow: "1 minute" } } };
  app.get("/v1/dealer/branches/:branchId/leads", { config: work }, leads.list);
  app.get(
    "/v1/dealer/branches/:branchId/leads/export",
    { config: { ...work, rateLimit: { max: 5, timeWindow: "1 minute" } } },
    leads.export,
  );
  const lead = "/v1/dealer/leads/:enquiryId";
  app.get(lead, { config: work }, leads.get);
  app.post(`${lead}/contact`, change, leads.viewContact);
  app.post(`${lead}/progress`, change, leads.progress);
  app.put(`${lead}/assignee`, change, leads.assign);

  app.post(
    "/v1/webhooks/brevo",
    { config: { access: PUBLIC, rateLimit: { max: 300, timeWindow: "1 minute" } } },
    options.emailReports.receive,
  );
}
