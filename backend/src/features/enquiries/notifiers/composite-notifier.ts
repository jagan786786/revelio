/**
 * COMPOSITE: tells every notifier about each event, so logging, in-app notifications and
 * (later) email to the showroom can all listen without knowing about each other. One
 * failing notifier doesn't stop the others; the first error is re-thrown afterwards.
 */
import type {
  Enquiry,
  EnquiryNotifier,
  EnquiryStatusChange,
  ShowroomContact,
} from "../models/enquiry.model.js";

export class CompositeEnquiryNotifier implements EnquiryNotifier {
  private readonly notifiers: readonly EnquiryNotifier[];

  constructor(...notifiers: EnquiryNotifier[]) {
    this.notifiers = notifiers;
  }

  enquiryCreated(enquiry: Enquiry, contact: ShowroomContact): Promise<void> {
    return this.all((notifier) => notifier.enquiryCreated(enquiry, contact));
  }

  enquiryStatusChanged(change: EnquiryStatusChange): Promise<void> {
    return this.all((notifier) => notifier.enquiryStatusChanged(change));
  }

  private async all(call: (notifier: EnquiryNotifier) => Promise<void>): Promise<void> {
    const results = await Promise.allSettled(this.notifiers.map(call));
    const failure = results.find((result) => result.status === "rejected");
    if (failure) throw failure.reason;
  }
}
