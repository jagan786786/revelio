/**
 * Emails the team about a new enquiry. No buyer details in it: email is copied, forwarded and
 * kept for years, so it only says that someone is waiting and links to the inbox.
 */
import type { EmailSender } from "../../../shared/email/email-sender.js";
import type { AdminEnquiry } from "../models/enquiry.model.js";

export type NewEnquiryAlertOptions = { recipients: string[]; appUrl: string };

export class NewEnquiryAlert {
  constructor(
    private readonly email: EmailSender,
    private readonly options: NewEnquiryAlertOptions,
  ) {}

  send(enquiry: AdminEnquiry): Promise<void> {
    const reference = enquiry.id.slice(0, 8).toUpperCase();
    return this.email.send({
      to: this.options.recipients,
      subject: `New enquiry ${reference}: ${enquiry.showroomName}`,
      text: [
        `A buyer is waiting to hear from ${enquiry.showroomName} about the ${enquiry.variantName}.`,
        "",
        `Open the inbox: ${this.options.appUrl}/admin/enquiries?q=${reference}`,
      ].join("\n"),
      idempotencyKey: `enquiry-created-${enquiry.id}`,
    });
  }
}
