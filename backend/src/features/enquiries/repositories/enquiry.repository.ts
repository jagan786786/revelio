/**
 * REPOSITORY (interface) for enquiries.
 */
import type {
  AdminEnquiry,
  EnquiryDetail,
  EnquiryNote,
  InboxFilter,
  StatusMove,
  Enquiry,
  EnquiryStatusChange,
  EnquiryStatusChanged,
  EnquirySummary,
  ForwardingOutcome,
  NewEnquiry,
  StatusChangeResult,
} from "../models/enquiry.model.js";

/** `not_asked`: the dealer hasn't reported a sale. */
export type PurchaseAnswered = "answered" | "not_found" | "not_asked";

export interface EnquiryRepository {
  /**
   * Stores the enquiry once per (user, idempotency key). A second call with the same key
   * returns the stored one with `created: false` (it may differ: the service checks).
   */
  createOnce(enquiry: NewEnquiry): Promise<{ enquiry: Enquiry; created: boolean }>;
  /** Newest first, with names joined in (one query, no N+1). */
  listForUser(userId: string, limit: number): Promise<EnquirySummary[]>;
  /**
   * Admin inbox: every buyer's enquiries, newest first. `after` is
   * the id of the last enquiry already shown (null = from the top).
   */
  listAll(filter: InboxFilter, after: string | null, limit: number): Promise<AdminEnquiry[]>;
  findForAdmin(enquiryId: string): Promise<AdminEnquiry | null>;
  findDetail(enquiryId: string): Promise<EnquiryDetail | null>;
  /** The buyer's number; `by` having seen it is logged with it. Null when not found. */
  viewPhone(enquiryId: string, by: string): Promise<string | null>;
  /**
   * The enquiry with the buyer's number, for `by` to send to the showroom's WhatsApp number; that is
   * logged. `check` sees it as it is now and throws if it may not go there; then nothing is logged.
   */
  viewForWhatsApp(
    enquiryId: string,
    by: string,
    check: (enquiry: AdminEnquiry) => void,
  ): Promise<AdminEnquiry | null>;
  /** Null when there is no such enquiry. */
  addNote(enquiryId: string, body: string, by: string): Promise<EnquiryNote | null>;
  /**
   * Moves the enquiry only if it is in one of `move.from`, atomically: of two admins
   * changing it at once, the second sees the first one's status. The event that tells the
   * buyer is stored in the same transaction, so it can't be lost.
   */
  changeStatus(enquiryId: string, move: StatusMove): Promise<StatusChangeResult>;
  /**
   * Emails an enquiry that is still waiting, holding it (and the showroom's address) meanwhile:
   * staff who pass it on, a buyer who closes their account and a report that the email came back
   * all take their turn. The outcome is stored in the same transaction; if `send` throws, nothing
   * is. Null when nobody is waiting.
   */
  forward(
    enquiryId: string,
    by: string,
    send: (enquiry: AdminEnquiry) => Promise<ForwardingOutcome>,
  ): Promise<{ enquiry: AdminEnquiry; outcome: ForwardingOutcome } | null>;
  /**
   * The email to the showroom came back. The first report leaves a note, and if that email is why
   * the enquiry counts as passed on, makes it new again, with the events that tell the buyer and
   * the team. Repeating it does nothing.
   */
  recordBounce(enquiryId: string, by: string): Promise<void>;
  /**
   * What to tell the buyer about a stored event; null if the enquiry has moved
   * on (the later event tells them) or been deleted since.
   */
  findStatusChange(event: EnquiryStatusChanged): Promise<EnquiryStatusChange | null>;
  /** The buyer says whether they bought the car there, once the dealer said so; they may change it. */
  answerPurchase(enquiryId: string, userId: string, bought: boolean): Promise<PurchaseAnswered>;
  /** Whether the offer belongs to that showroom and car. */
  offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean>;
}
