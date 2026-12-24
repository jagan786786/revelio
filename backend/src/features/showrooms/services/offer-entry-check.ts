/**
 * Checks a quote an admin enters (typed, corrected or imported) before it is saved: its dates,
 * and whether its amounts look like a slip of the finger.
 */
import {
  assertNotInFuture,
  assertStartsSoonEnough,
  UnusualAmountError,
} from "../../../shared/domain/admin-entry.js";
import { DomainError } from "../../../shared/errors/problem.js";
import type { Clock } from "../../../shared/utils/time.js";
import { unusualAmounts } from "../engine/offer-sanity.js";
import type {
  FairPriceForShowrooms,
  FairPriceSource,
  LineAuditor,
  NewShowroomOffer,
} from "../models/showroom.model.js";
import type { ShowroomRepository } from "../repositories/showroom.repository.js";

export type CheckedOffer = Pick<
  NewShowroomOffer,
  "showroomId" | "variantId" | "ownerType" | "effectiveFrom" | "collectedOn" | "charges"
>;

export class OfferEntryCheck<Fair extends FairPriceForShowrooms = FairPriceForShowrooms> {
  constructor(
    private readonly showrooms: Pick<ShowroomRepository, "findShowroom">,
    private readonly fairPrices: FairPriceSource<Fair>,
    private readonly auditLines: LineAuditor<Fair>,
    private readonly clock: Clock,
  ) {}

  async assertPlausible(offer: CheckedOffer, confirmUnusual: boolean): Promise<void> {
    const now = this.clock();
    assertStartsSoonEnough(offer.effectiveFrom, now);
    assertNotInFuture("The collected-on date", offer.collectedOn, now);
    if (confirmUnusual) return;

    const fair = await this.fairPriceFor(offer);
    if (!fair) return;
    const problems = unusualAmounts(offer.charges, this.auditLines(offer.charges, fair), fair);
    if (problems.length > 0)
      throw new UnusualAmountError(`${problems.join(" ")} Check the digits.`);
  }

  /** Null when there is nothing to compare with (no price for this car or place yet). */
  private async fairPriceFor(offer: CheckedOffer): Promise<Fair | null> {
    const showroom = await this.showrooms.findShowroom(offer.showroomId);
    if (!showroom) return null; // saving it reports the missing showroom
    try {
      return await this.fairPrices.calculate({
        variantId: offer.variantId,
        pincode: showroom.pincode,
        ownerType: offer.ownerType,
        paymentMode: "cash",
        asOf: offer.effectiveFrom,
      });
    } catch (error) {
      if (error instanceof DomainError && error.status < 500) return null;
      throw error;
    }
  }
}
