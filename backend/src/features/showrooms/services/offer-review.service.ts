/**
 * SERVICE: a reviewer approves or rejects a quote. Buyers see approved quotes only, so approving
 * checks that there is something right to show: the quote is still current, and we can work out
 * the car's fair price there for every kind of buyer.
 */
import { RecordNotFoundError } from "../../../shared/domain/admin-entry.js";
import { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";
import { DomainError } from "../../../shared/errors/problem.js";
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { offerVisibility } from "../engine/offer-visibility.js";
import { CannotApproveError } from "../errors/showroom.errors.js";
import type { FairPriceSource } from "../models/showroom.model.js";
import type {
  OfferRecord,
  OfferRecordRepository,
} from "../repositories/offer-record.repository.js";
import type {
  NewReview,
  OfferReview,
  OfferReviewRepository,
} from "../repositories/offer-review.repository.js";
import type { ShowroomRepository } from "../repositories/showroom.repository.js";

export class OfferReviewService {
  constructor(
    private readonly reviews: OfferReviewRepository,
    private readonly offers: Pick<OfferRecordRepository, "find">,
    private readonly showrooms: Pick<ShowroomRepository, "findShowroom">,
    private readonly fairPrices: FairPriceSource,
    private readonly hiddenAfterDays: number,
    private readonly clock: Clock = systemClock,
    /** Called once a decision is saved: buyers may have to be told now. */
    private readonly onReviewed: () => void = () => undefined,
  ) {}

  /** Every decision, with the evidence: for reviewers only. */
  async list(offerId: number): Promise<OfferReview[]> {
    if (!(await this.offers.find(offerId))) throw new RecordNotFoundError("quote", offerId);
    return this.reviews.list(offerId);
  }

  async review(offerId: number, review: NewReview): Promise<{ id: number; version: number }> {
    if (review.decision === "approved") {
      const offer = await this.offers.find(offerId);
      if (!offer) throw new RecordNotFoundError("quote", offerId);
      // A withdrawn or changed one is refused by the repository, under its lock.
      if (!offer.withdrawnAt) await this.assertWorthShowing(offer);
    }
    const saved = await this.reviews.add(offerId, review);
    this.onReviewed();
    return saved;
  }

  private async assertWorthShowing(offer: OfferRecord): Promise<void> {
    const today = todayInIndia(this.clock());
    const once = offerVisibility({ ...offer, review: "approved" }, today, this.hiddenAfterDays);
    if (once === "expired") throw new CannotApproveError("This quote has ended.");
    if (once === "too_old") {
      throw new CannotApproveError(
        `This quote was collected on ${offer.collectedOn}, too long ago to show. Collect a new one.`,
      );
    }
    const showroom = await this.showrooms.findShowroom(offer.showroomId);
    if (!showroom) throw new CannotApproveError("This showroom is hidden. Show it first.");
    const asOf = offer.validFrom > today ? offer.validFrom : today;
    for (const ownerType of OWNER_TYPES) {
      for (const paymentMode of PAYMENT_MODES) {
        await this.assertPriceable(offer.variantId, showroom.pincode, {
          ownerType,
          paymentMode,
          asOf,
        });
      }
    }
  }

  private async assertPriceable(
    variantId: string,
    pincode: string,
    purchase: Pick<
      Parameters<FairPriceSource["calculate"]>[0],
      "ownerType" | "paymentMode" | "asOf"
    >,
  ): Promise<void> {
    try {
      await this.fairPrices.calculate({ variantId, pincode, ...purchase });
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
      throw new CannotApproveError(`We can't check this quote yet. ${error.message}`);
    }
  }
}
