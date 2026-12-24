/**
 * CONTROLLER: POST /v1/webhooks/resend, called by the email provider, not by our app. Off (404)
 * until RESEND_WEBHOOK_SECRET is set; then a report needs the provider's signature. A report about
 * any other email is answered 204 too, so that the provider doesn't repeat it.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { isSignedByResend, undeliveredTags } from "../../../shared/email/resend-webhook.js";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import { ENQUIRY_TAG } from "../alerts/showroom-email.js";

export type EmailReports = {
  secret: string | null;
  emailBounced: (enquiryId: string) => Promise<void>;
};

export class EmailReportController {
  constructor(private readonly reports: EmailReports) {}

  receive = async (request: FastifyRequest, reply: FastifyReply) => {
    const { secret, emailBounced } = this.reports;
    if (secret === null) throw httpErrors.notFound();
    const body = request.body as string; // the exact bytes that were signed (see the route)
    if (typeof body !== "string" || !isSignedByResend(secret, request.headers, body)) {
      throw httpErrors.unauthorized();
    }
    const enquiryId = z.uuid().safeParse(undeliveredTags(body)?.[ENQUIRY_TAG]);
    if (enquiryId.success) await emailBounced(enquiryId.data);
    return reply.code(204).send();
  };
}
