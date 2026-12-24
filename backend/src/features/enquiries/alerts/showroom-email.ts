/**
 * Passes an enquiry on to its showroom by email. The one email with a buyer's details in it: the
 * buyer agreed that this showroom gets them (consented_at), so it goes to that address only. The
 * subject holds none, because it shows on locked phones and in other people's lists.
 */
import type { EmailSender } from "../../../shared/email/email-sender.js";
import type { AdminEnquiry, ContactChannel } from "../models/enquiry.model.js";

const PREFERS: Record<ContactChannel, string> = {
  call: "a phone call",
  whatsapp: "WhatsApp",
  email: "email (ask for the address when you call)",
};

/** The tag that says which enquiry a returned email was about. */
export const ENQUIRY_TAG = "enquiry_id";

export class ShowroomEmail {
  constructor(private readonly email: EmailSender) {}

  send(enquiry: AdminEnquiry, address: string): Promise<void> {
    const reference = enquiry.id.slice(0, 8).toUpperCase();
    return this.email.send({
      to: [address],
      subject: `FairQuote enquiry ${reference}: ${enquiry.variantName}`,
      text: [
        `Hello ${enquiry.showroomName},`,
        "",
        `A buyer on FairQuote would like to hear from you about the ${enquiry.variantName}.`,
        "",
        `Name: ${enquiry.buyerName}`,
        `Mobile: ${enquiry.phone}`,
        `Prefers: ${PREFERS[enquiry.preferredContact]}`,
        ...(enquiry.message ? [`Message: ${enquiry.message}`] : []),
        `Reference: ${reference}`,
        "",
        "They agreed to share their name and number with your showroom, for this car only. Please",
        "contact them directly: a reply to this email doesn't reach them.",
      ].join("\n"),
      // Kept by the provider for a day, so a retry after a crash doesn't send it twice.
      idempotencyKey: `enquiry-to-showroom-${enquiry.id}`,
      tags: { [ENQUIRY_TAG]: enquiry.id },
    });
  }
}
