/**
 * Emails a buyer when their enquiry moves on. The address is read from the sign-in provider at
 * that moment and never stored here, so there is one place it can be changed or removed.
 */
import type { EmailSender } from "../../../shared/email/email-sender.js";
import type { EnquiryStatusChange } from "../models/enquiry.model.js";

/** Where a buyer's address comes from. */
export interface BuyerContacts {
  findById(userId: string): Promise<{ email: string } | null>;
}

const MESSAGE = {
  sent: (showroom: string, car: string) =>
    `We passed your enquiry about the ${car} to ${showroom}. Expect them to get in touch soon.`,
  closed: (showroom: string, car: string) =>
    `Your enquiry to ${showroom} about the ${car} is closed. You can contact another showroom from the Showrooms page.`,
  new: (showroom: string, car: string) =>
    `We reopened your enquiry about the ${car}. We'll tell you when it reaches ${showroom}.`,
};

export class BuyerEmail {
  constructor(
    private readonly email: EmailSender,
    private readonly contacts: BuyerContacts,
    /** False when the buyer turned enquiry updates off. */
    private readonly wants: (userId: string) => Promise<boolean>,
    private readonly appUrl: string,
  ) {}

  async send(change: EnquiryStatusChange): Promise<void> {
    if (!(await this.wants(change.userId))) return;
    const buyer = await this.contacts.findById(change.userId);
    if (!buyer?.email) return;
    const { enquiryId, status, changedAt = "", showroomName, variantName } = change;
    await this.email.send({
      to: [buyer.email],
      subject: `Your enquiry to ${showroomName}`,
      text: [
        MESSAGE[status](showroomName, variantName),
        "",
        `See it: ${this.appUrl}/settings?tab=enquiries`,
        `Turn these emails off: ${this.appUrl}/settings?tab=notifications`,
      ].join("\n"),
      idempotencyKey: `enquiry-${enquiryId}-${status}-${changedAt}`,
    });
  }
}
