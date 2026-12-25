/**
 * ROUTES:
 *   POST /v1/enquiries    enquiries:create, 10/min (Idempotency-Key required)
 *   GET  /v1/enquiries    enquiries:read-own (only the caller's own)
 *   GET   /v1/admin/enquiries               enquiries:manage (admin network) the inbox
 *   GET   /v1/admin/enquiries/:enquiryId    enquiries:manage (admin network) notes and history
 *   PATCH /v1/admin/enquiries/:enquiryId    enquiries:manage (admin network) move it on
 *   POST  /v1/admin/enquiries/:enquiryId/contact  enquiries:manage (admin network) the buyer's number
 *   POST  /v1/admin/enquiries/:enquiryId/whatsapp-message  enquiries:manage (admin network) write it
 *   POST  /v1/admin/enquiries/:enquiryId/notes  enquiries:manage (admin network) add a note
 *   POST  /v1/webhooks/resend              the email provider, by its signature
 */
import type { FastifyInstance } from "fastify";
import { PUBLIC } from "../../../shared/security/access-control.js";
import type { EmailReportController } from "../controllers/email-report.controller.js";
import type { EnquiryController } from "../controllers/enquiry.controller.js";

export function enquiryRoutes(
  app: FastifyInstance,
  options: { controller: EnquiryController; emailReports: EmailReportController },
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
  app.post(`${one}/whatsapp-message`, { config: write }, controller.writeWhatsApp);
  app.post(`${one}/notes`, { config: write }, controller.addNote);

  // On its own instance: the signature is over the body as it was sent, so it isn't parsed here.
  app.register((webhooks, _options, done) => {
    webhooks.removeContentTypeParser("application/json");
    webhooks.addContentTypeParser(
      "application/json",
      { parseAs: "string" },
      (_request, body, parsed) => {
        parsed(null, body);
      },
    );
    webhooks.post(
      "/v1/webhooks/resend",
      { config: { access: PUBLIC, rateLimit: { max: 300, timeWindow: "1 minute" } } },
      options.emailReports.receive,
    );
    done();
  });
}
