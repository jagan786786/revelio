/**
 * SERVICE: compare showrooms for a car near a buyer, show one showroom, publish an offer.
 *
 * Gets the fair price and the line audit through ports (container.ts wires the fair-price
 * service and the quote-audit engine), so this feature imports no other. A comparison prices
 * the car ONCE, then audits each showroom's quote against that fair price in memory.
 * Read paths are stateless; the one write (publish) runs in a locked transaction in the
 * repository.
 */
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import { evaluateOffer, requiredCharges } from "../engine/offer-evaluator.js";
import { OWNER_TYPES } from "../../../shared/domain/purchase.js";
import { adjustFor, chargeDifferences } from "../engine/buyer-adjustment.js";
import { rankOffers } from "../engine/ranking.js";
import { OfferEntryCheck } from "./offer-entry-check.js";
import {
  OfferNotFoundError,
  PincodeNotLocatedError,
  ShowroomNotFoundError,
} from "../errors/showroom.errors.js";
import {
  type ComparisonRequest,
  type FairPriceForShowrooms,
  type FairPriceSource,
  type LineAuditor,
  type NewShowroomOffer,
  type OfferStatus,
  type PublishedOffer,
  type Showroom,
  type ShowroomComparison,
  type ShowroomContact,
  type ShowroomOffer,
} from "../models/showroom.model.js";
import type { ShowroomRepository } from "../repositories/showroom.repository.js";

/**
 * What the showrooms feature can do, independent of how fair prices are typed. Controllers
 * and other features depend on this, not on the class (dependency inversion).
 */
export interface ShowroomUseCases {
  compare(request: ComparisonRequest): Promise<ShowroomComparison>;
  getShowroom(
    showroomId: string,
    asOf?: IsoDate,
  ): Promise<{ showroom: Showroom; offers: ShowroomOffer[]; asOf: IsoDate }>;
  findContact(showroomId: string, variantId: string): Promise<ShowroomContact | null>;
  /** Whether a quote a buyer was told about can still be had. */
  getOfferStatus(offerId: number): Promise<OfferStatus>;
  publishOffer(
    offer: NewShowroomOffer,
    options?: { confirmUnusual?: boolean },
  ): Promise<PublishedOffer>;
}

/** At most this many showrooms in one comparison (the best by the chosen ranking). */
export const MAX_RESULTS = 50;

export class ShowroomService<
  Fair extends FairPriceForShowrooms = FairPriceForShowrooms,
> implements ShowroomUseCases {
  private readonly entryCheck: OfferEntryCheck<Fair>;

  constructor(
    private readonly repository: ShowroomRepository,
    private readonly fairPrices: FairPriceSource<Fair>,
    private readonly auditLines: LineAuditor<Fair>,
    private readonly clock: Clock = systemClock,
  ) {
    this.entryCheck = new OfferEntryCheck(repository, fairPrices, auditLines, clock);
  }

  async compare(request: ComparisonRequest): Promise<ShowroomComparison> {
    // Price the car first: it also validates the variant and pincode with clear errors.
    const [fairs, origin] = await Promise.all([
      this.fairPrices.calculateByOwner(request),
      this.repository.findPincodeLocation(request.pincode),
    ]);
    if (!origin) throw new PincodeNotLocatedError(request.pincode);
    const fair = fairs[request.ownerType];
    if (!fair) throw new Error("calculateByOwner left out the kind of buyer it was asked for");
    const differences = chargeDifferences(fairs, request.ownerType);

    const {
      offers: nearby,
      total,
      extremes,
    } = await this.repository.findOffersNear({
      variantId: request.variantId,
      origin,
      radiusKm: request.radiusKm,
      asOf: fair.asOf,
      ranking: request.ranking,
      required: requiredCharges(fair).map((charge) => charge.code),
      limit: MAX_RESULTS,
      ownerType: request.ownerType,
      quotesFor: OWNER_TYPES.filter((ownerType) => fairs[ownerType]),
      differences,
    });
    const evaluated = nearby.map((entry) => {
      const { charges, adjustment } = adjustFor(entry.offer, differences);
      const evaluation = evaluateOffer(
        { ...entry.offer, charges },
        this.auditLines(charges, fair),
        fair,
        fair.asOf,
      );
      return { ...entry, adjustment, evaluation };
    });

    return {
      variantId: request.variantId,
      asOf: fair.asOf,
      origin: {
        pincode: request.pincode,
        location: { latitude: origin.latitude, longitude: origin.longitude },
      },
      radiusKm: request.radiusKm,
      ranking: request.ranking,
      fair: {
        fixedTotal: fair.fixedTotal,
        onRoadLow: fair.onRoad.low,
        onRoadHigh: fair.onRoad.high,
      },
      offers: rankOffers(evaluated, request.ranking, extremes),
      total,
      extremes,
    };
  }

  async getShowroom(
    showroomId: string,
    asOf?: IsoDate,
  ): Promise<{ showroom: Showroom; offers: ShowroomOffer[]; asOf: IsoDate }> {
    const date = asOf ?? todayInIndia(this.clock());
    const showroom = await this.repository.findShowroom(showroomId);
    if (!showroom) throw new ShowroomNotFoundError(showroomId);
    const offers = await this.repository.findCurrentOffers(showroomId, date);
    return { showroom, offers, asOf: date };
  }

  async getOfferStatus(offerId: number): Promise<OfferStatus> {
    const status = await this.repository.findOfferStatus(offerId, todayInIndia(this.clock()));
    if (!status) throw new OfferNotFoundError(offerId);
    return status;
  }

  /** For the enquiries feature (through its port): how to reach a showroom about a car. */
  async findContact(showroomId: string, variantId: string): Promise<ShowroomContact | null> {
    return this.repository.findContact(showroomId, variantId);
  }

  /** Records the quote. Buyers see it, and are told about it, once a reviewer approves it. */
  async publishOffer(
    offer: NewShowroomOffer,
    options: { confirmUnusual?: boolean } = {},
  ): Promise<PublishedOffer> {
    await this.entryCheck.assertPlausible(offer, options.confirmUnusual ?? false);
    return this.repository.publishOffer(offer);
  }
}
