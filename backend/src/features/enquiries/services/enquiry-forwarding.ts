/**
 * SERVICE: what happens to an enquiry that was just made (from the outbox, so it is retried).
 *
 * With showroom emails on and an address on file, it goes to the showroom and is marked as passed
 * on, which tells the buyer. Otherwise, or when the address is refused, it stays new and the team
 * is told that someone is waiting. An email that comes back later makes it new again.
 */
import { EmailRefusedError } from "../../../shared/email/email-sender.js";
import type { NewEnquiryAlert } from "../alerts/new-enquiry-alert.js";
import type { ShowroomEmail } from "../alerts/showroom-email.js";
import { statusesBefore, type AdminEnquiry } from "../models/enquiry.model.js";
import type { EnquiryRepository } from "../repositories/enquiry.repository.js";

/** Who did it, in the enquiry's history: nobody on the team. */
export const AUTOMATIC = "fairquote";

export class EnquiryForwarding {
  constructor(
    private readonly enquiries: Pick<
      EnquiryRepository,
      "findForAdmin" | "changeStatus" | "addNote" | "recordBounce"
    >,
    /** null = switched off: the team passes every enquiry on. */
    private readonly showroomEmail: Pick<ShowroomEmail, "send"> | null,
    private readonly teamAlert: Pick<NewEnquiryAlert, "send"> | null,
  ) {}

  async handle(enquiryId: string): Promise<void> {
    const enquiry = await this.enquiries.findForAdmin(enquiryId);
    // Deleted, or someone was faster (or this is a retry after it was sent): nobody is waiting.
    if (enquiry?.status !== "new") return;

    const outcome = await this.emailShowroom(enquiry);
    if (outcome === "sent") return;
    await this.teamAlert?.send(enquiry);
    if (outcome === "refused") {
      const note = `The email to the showroom didn't arrive. Pass this on by hand, and check the showroom's address.`;
      await this.enquiries.addNote(enquiryId, note, AUTOMATIC);
    }
  }

  /** The provider says that the email to the showroom never arrived. */
  emailBounced(enquiryId: string): Promise<void> {
    return this.enquiries.recordBounce(enquiryId, AUTOMATIC);
  }

  private async emailShowroom(enquiry: AdminEnquiry): Promise<"sent" | "refused" | "not_tried"> {
    const address = enquiry.showroomContact.email;
    if (enquiry.showroomEmailBounced) return "refused";
    if (!this.showroomEmail || !address || !enquiry.consentedAt) return "not_tried";
    try {
      await this.showroomEmail.send(enquiry, address);
    } catch (error) {
      if (error instanceof EmailRefusedError) return "refused";
      throw error; // the provider is down: tried again later
    }
    // Someone may have passed it on by hand meanwhile; then it is already where it should be.
    const moved = await this.enquiries.changeStatus(enquiry.id, {
      to: "sent",
      from: statusesBefore("sent"),
      closeReason: null,
      by: AUTOMATIC,
      via: "email",
    });
    const cameBack = moved.outcome === "not_allowed" && moved.current === "new";
    return cameBack ? "refused" : "sent";
  }
}
