/**
 * SERVICE: a signed-in buyer contacts a showroom about a car.
 *
 * Checks the showroom (through the ShowroomDirectory port) and the offer, stores the
 * enquiry once per Idempotency-Key, then tells the notifier. A notifier failure never fails
 * the buyer's request: the enquiry is already stored and can be forwarded again.
 */
import {
  EnquiryShowroomNotFoundError,
  IdempotencyKeyReusedError,
  OfferNotForThisEnquiryError,
} from "../errors/enquiry.errors.js";
import type {
  Enquiry,
  EnquiryNotifier,
  EnquiryReceipt,
  EnquirySummary,
  NewEnquiry,
  ShowroomDirectory,
} from "../models/enquiry.model.js";
import type { EnquiryRepository } from "../repositories/enquiry.repository.js";

const LIST_LIMIT = 50;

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
