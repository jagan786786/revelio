/**
 * OBSERVER implementation: records that an enquiry was made. Logs ids only, never the
 * buyer's name or phone (logs are not the place for personal data).
 */
import type { FastifyBaseLogger } from "fastify";
import type {
  Enquiry,
  EnquiryNotifier,
  EnquiryStatusChange,
  ShowroomContact,
} from "../models/enquiry.model.js";

export class LoggingEnquiryNotifier implements EnquiryNotifier {
  constructor(private readonly log: Pick<FastifyBaseLogger, "info">) {}

  enquiryCreated(enquiry: Enquiry, contact: ShowroomContact): Promise<void> {
    this.log.info(
      { enquiryId: enquiry.id, showroomId: contact.showroomId, variantId: enquiry.variantId },
      "new enquiry",
    );
    return Promise.resolve();
  }

  enquiryStatusChanged(change: EnquiryStatusChange): Promise<void> {
    this.log.info({ enquiryId: change.enquiryId, status: change.status }, "enquiry status changed");
    return Promise.resolve();
  }
}
