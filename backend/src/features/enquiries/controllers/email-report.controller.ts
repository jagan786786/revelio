/**
 * CONTROLLER: POST /v1/webhooks/brevo, called by the email provider, not by our app. Off (404)
 * until BREVO_WEBHOOK_TOKEN is set; then a report needs that token. A report about any other email
 * is answered 204 too, so that the provider doesn't repeat it.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { undeliveredTag } from "../../../shared/email/brevo-webhook.js";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import { hasBearer } from "../../../shared/security/bearer.js";
import { ENQUIRY_TAG } from "../alerts/showroom-email.js";

export type EmailReports = {
  token: string | null;
  emailBounced: (enquiryId: string) => Promise<void>;
};

export class EmailReportController {
  constructor(private readonly reports: EmailReports) {}

  receive = async (request: FastifyRequest, reply: FastifyReply) => {
    const { token, emailBounced } = this.reports;
    if (token === null) throw httpErrors.notFound();
    if (!hasBearer(request.headers.authorization, token)) throw httpErrors.unauthorized();
    const enquiryId = z.uuid().safeParse(undeliveredTag(request.body, ENQUIRY_TAG));
    if (enquiryId.success) await emailBounced(enquiryId.data);
    return reply.code(204).send();
  };
}
