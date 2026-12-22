/**
 * REPOSITORY (interface) for enquiries.
 */
import type {
  AdminEnquiry,
  Enquiry,
  EnquiryStatus,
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
  /** Admin inbox: every buyer's enquiries, newest first, optionally of one status. */
  listAll(status: EnquiryStatus | null, limit: number): Promise<AdminEnquiry[]>;
  /**
   * Moves the enquiry to `to` only if it is in one of `from`, atomically: of two admins
   * changing it at once, the second sees the first one's status.
   */
  changeStatus(
    enquiryId: string,
    to: EnquiryStatus,
    from: EnquiryStatus[],
  ): Promise<StatusChangeResult>;
  /** Whether the offer belongs to that showroom and car. */
  offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean>;
}
