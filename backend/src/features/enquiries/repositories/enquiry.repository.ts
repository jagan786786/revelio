/**
 * REPOSITORY (interface) for enquiries.
 */
import type {
  AdminEnquiry,
  Enquiry,
  EnquiryStatus,
  EnquiryStatusChange,
  EnquiryStatusChanged,
  EnquirySummary,
  NewEnquiry,
  StatusChangeResult,
} from "../models/enquiry.model.js";

export interface EnquiryRepository {
  /**
   * Stores the enquiry once per (user, idempotency key). A second call with the same key
   * returns the stored one with `created: false` (it may differ: the service checks).
   */
  createOnce(enquiry: NewEnquiry): Promise<{ enquiry: Enquiry; created: boolean }>;
  /** Newest first, with names joined in (one query, no N+1). */
  listForUser(userId: string, limit: number): Promise<EnquirySummary[]>;
  /**
   * Admin inbox: every buyer's enquiries, newest first, optionally of one status. `after` is
   * the id of the last enquiry already shown (null = from the top).
   */
  listAll(
    status: EnquiryStatus | null,
    after: string | null,
    limit: number,
  ): Promise<AdminEnquiry[]>;
  /**
   * Moves the enquiry to `to` only if it is in one of `from`, atomically: of two admins
   * changing it at once, the second sees the first one's status. The event that tells the
   * buyer is stored in the same transaction, so it can't be lost.
   */
  changeStatus(
    enquiryId: string,
    to: EnquiryStatus,
    from: EnquiryStatus[],
  ): Promise<StatusChangeResult>;
  /** What to tell the buyer about a stored event; null if the enquiry has been deleted since. */
  findStatusChange(event: EnquiryStatusChanged): Promise<EnquiryStatusChange | null>;
  /** Whether the offer belongs to that showroom and car. */
  offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean>;
}
