/**
 * REPOSITORY (interface) for enquiries.
 */
import type { Enquiry, NewEnquiry } from "../models/enquiry.model.js";

export interface EnquiryRepository {
  /**
   * Stores the enquiry once per (user, idempotency key). A second call with the same key
   * returns the stored one with `created: false` (it may differ: the service checks).
   */
  createOnce(enquiry: NewEnquiry): Promise<{ enquiry: Enquiry; created: boolean }>;
  listForUser(userId: string, limit: number): Promise<Enquiry[]>;
  /** Whether the offer belongs to that showroom and car. */
  offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean>;
}
