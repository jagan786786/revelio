/**
 * SERVICE: a signed-in buyer contacts a showroom about a car.
 *
 * Checks the showroom (through the ShowroomDirectory port) and the offer, stores the
 * enquiry once per Idempotency-Key, then tells the notifier. A notifier failure never fails
 * the buyer's request: the enquiry is already stored and can be forwarded again.
 */
import {
  EnquiryNotForWhatsAppError,
  EnquiryNotFoundError,
  SaleNotReportedError,
  EnquiryShowroomNotFoundError,
  EnquiryStatusNotAllowedError,
  IdempotencyKeyReusedError,
  OfferNotForThisEnquiryError,
} from "../errors/enquiry.errors.js";
import {
  statusesBefore,
  type AdminEnquiry,
  type Enquiry,
  type EnquiryNotifier,
  type EnquiryReceipt,
  type EnquiryStatus,
  type EnquirySummary,
  type CloseReason,
  type EnquiryDetail,
  type EnquiryNote,
  type InboxFilter,
  type InboxPage,
  type NewEnquiry,
  type ShowroomDirectory,
} from "../models/enquiry.model.js";
import { toPage } from "../../../shared/http/paging.js";
import { whatsAppToShowroom } from "../alerts/enquiry-text.js";
import type { EnquiryRepository } from "../repositories/enquiry.repository.js";

const LIST_LIMIT = 50;
export const INBOX_PAGE_SIZE = 50;

export class EnquiryService {
  constructor(
    private readonly repository: EnquiryRepository,
    private readonly showrooms: ShowroomDirectory,
    private readonly notifier: EnquiryNotifier,
    private readonly onNotifyError: (error: unknown) => void = () => undefined,
  ) {}

  async create(input: NewEnquiry): Promise<EnquiryReceipt> {
    const contact = await this.showrooms.findContact(input.showroomId, input.variantId);
    if (!contact) throw new EnquiryShowroomNotFoundError(input.showroomId);
    if (
      input.offerId !== null &&
      !(await this.repository.offerMatches(input.offerId, input.showroomId, input.variantId))
    ) {
      throw new OfferNotForThisEnquiryError();
    }

    const { enquiry, created } = await this.repository.createOnce(input);
    // A replay must be the same request; a reused key for something else is a client bug.
    if (!created && !sameRequest(enquiry, input)) throw new IdempotencyKeyReusedError();

    if (created) {
      await this.notifier.enquiryCreated(enquiry, contact).catch(this.onNotifyError);
    }
    return { enquiry, created, contact };
  }

  listMine(userId: string): Promise<EnquirySummary[]> {
    return this.repository.listForUser(userId, LIST_LIMIT);
  }

  /** Whether the buyer bought the car there: only they can say so, and only this counts as a sale. */
  async answerPurchase(enquiryId: string, userId: string, bought: boolean): Promise<void> {
    const result = await this.repository.answerPurchase(enquiryId, userId, bought);
    if (result === "not_found") throw new EnquiryNotFoundError(enquiryId);
    if (result === "not_asked") throw new SaleNotReportedError();
  }

  /** Admin inbox, newest first, one page at a time. */
  async listInbox(filter: InboxFilter, after: string | null = null): Promise<InboxPage> {
    // One more than a page tells us whether there is a next one, without counting them all.
    const found = await this.repository.listAll(filter, after, INBOX_PAGE_SIZE + 1);
    const page = toPage(found, INBOX_PAGE_SIZE);
    return { enquiries: page.items, nextAfter: page.nextAfter };
  }

  /** Admin moves an enquiry on (see NEXT_STATUSES); the buyer is told. */
  async changeStatus(
    enquiryId: string,
    to: EnquiryStatus,
    { by, reason = null }: { by: string; reason?: CloseReason | null },
  ): Promise<AdminEnquiry> {
    const result = await this.repository.changeStatus(enquiryId, {
      to,
      from: statusesBefore(to),
      closeReason: to === "closed" ? reason : null,
      by,
    });
    if (result.outcome === "not_found") throw new EnquiryNotFoundError(enquiryId);
    if (result.outcome === "not_allowed")
      throw new EnquiryStatusNotAllowedError(result.current, to);

    const { enquiry, userId } = result;
    await this.notifier
      .enquiryStatusChanged({
        enquiryId: enquiry.id,
        userId,
        status: enquiry.status,
        showroomName: enquiry.showroomName,
        variantName: enquiry.variantName,
      })
      .catch(this.onNotifyError);
    return enquiry;
  }

  /** One enquiry with its notes and what happened to it. */
  async getDetail(enquiryId: string): Promise<EnquiryDetail> {
    const detail = await this.repository.findDetail(enquiryId);
    if (!detail) throw new EnquiryNotFoundError(enquiryId);
    return detail;
  }

  /** A buyer's number, on record that `by` looked at it. */
  async viewContact(enquiryId: string, by: string): Promise<{ phone: string }> {
    const phone = await this.repository.viewPhone(enquiryId, by);
    if (phone === null) throw new EnquiryNotFoundError(enquiryId);
    return { phone };
  }

  /**
   * A WhatsApp chat with the showroom, the enquiry written out in it. Made here and not from what the
   * inbox shows: that page can be hours old, and the number changed or no longer confirmed.
   */
  async writeWhatsApp(enquiryId: string, by: string): Promise<{ link: string }> {
    const enquiry = await this.repository.viewForWhatsApp(enquiryId, by, whatsAppAllowed);
    if (!enquiry) throw new EnquiryNotFoundError(enquiryId);
    return { link: whatsAppToShowroom(enquiry, confirmedWhatsApp(enquiry)) };
  }

  async addNote(enquiryId: string, body: string, by: string): Promise<EnquiryNote> {
    const note = await this.repository.addNote(enquiryId, body, by);
    if (!note) throw new EnquiryNotFoundError(enquiryId);
    return note;
  }
}

function whatsAppAllowed(enquiry: AdminEnquiry): void {
  if (!enquiry.consentedAt) {
    throw new EnquiryNotForWhatsAppError(
      "no_consent",
      "There is no consent on record for this enquiry, so it can't be shared.",
    );
  }
  if (enquiry.status !== "new") {
    throw new EnquiryNotForWhatsAppError(
      "not_waiting",
      "This enquiry has already been passed on or closed. Reload the inbox.",
    );
  }
  confirmedWhatsApp(enquiry);
}

function confirmedWhatsApp({ showroomContact }: AdminEnquiry): string {
  const { whatsapp, whatsappConfirmed } = showroomContact;
  if (whatsapp !== null && whatsappConfirmed) return whatsapp;
  throw new EnquiryNotForWhatsAppError(
    "whatsapp_not_confirmed",
    "This showroom has no confirmed WhatsApp number any more. Reload the inbox.",
  );
}

function sameRequest(stored: Enquiry, input: NewEnquiry): boolean {
  return (
    stored.showroomId === input.showroomId &&
    stored.variantId === input.variantId &&
    stored.offerId === input.offerId &&
    stored.buyerName === input.buyerName &&
    stored.phone === input.phone &&
    stored.preferredContact === input.preferredContact &&
    stored.message === input.message
  );
}
