/**
 * SERVICE: what happens to an enquiry that was just made (from the outbox, so it is retried).
 *
 * With showroom emails on and an address the showroom has confirmed, it goes there and is marked as
 * passed on, which tells the buyer. Otherwise, or when it can't be delivered, it stays new and the
 * team is told that someone is waiting. An email that comes back later makes it new again.
 */
import { AUTOMATIC } from "../../../shared/activity/record-activity.js";
import { EmailRefusedError } from "../../../shared/email/email-sender.js";
import type { NewEnquiryAlert } from "../alerts/new-enquiry-alert.js";
import type { ShowroomEmail } from "../alerts/showroom-email.js";
import type { AdminEnquiry, ForwardingOutcome } from "../models/enquiry.model.js";
import type { EnquiryRepository } from "../repositories/enquiry.repository.js";

export class EnquiryForwarding {
  constructor(
    private readonly enquiries: Pick<EnquiryRepository, "forward" | "recordBounce">,
    /** null = switched off: the team passes every enquiry on. */
    private readonly showroomEmail: Pick<ShowroomEmail, "send"> | null,
    private readonly teamAlert: Pick<NewEnquiryAlert, "send"> | null,
  ) {}

  async handle(enquiryId: string): Promise<void> {
    const done = await this.enquiries.forward(enquiryId, AUTOMATIC, (enquiry) =>
      this.emailShowroom(enquiry),
    );
    // Null: deleted, or someone was faster (or this is a retry after it was sent).
    if (done && done.outcome !== "sent") await this.teamAlert?.send(done.enquiry);
  }

  /** The provider says that the email to the showroom never arrived. */
  emailBounced(enquiryId: string): Promise<void> {
    return this.enquiries.recordBounce(enquiryId, AUTOMATIC);
  }

  private async emailShowroom(enquiry: AdminEnquiry): Promise<ForwardingOutcome> {
    const { email: address, emailConfirmed } = enquiry.showroomContact;
    // Decided once: a retry (the team's alert failed, say) doesn't take it back from them.
    if (enquiry.leftToTeam || enquiry.showroomEmailFailed) return "not_tried";
    if (!enquiry.consentedAt) return "not_tried";
    if (!this.showroomEmail || !address || !emailConfirmed) return "not_tried";
    try {
      await this.showroomEmail.send(enquiry, address);
      return "sent";
    } catch (error) {
      if (error instanceof EmailRefusedError) return "not_delivered";
      throw error; // the provider is down: tried again later
    }
  }
}
