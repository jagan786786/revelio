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
import { distanceKm } from "../engine/distance.js";
import { DomainError } from "../../../shared/errors/problem.js";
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
  type PricesRequest,
  type PublishedOffer,
  type Showroom,
  type ShowroomComparison,
  type ShowroomContact,
  type ShowroomNearby,
  type ShowroomPrices,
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
  /** Its quotes as this buyer would pay them, each beside what is fair. */
  getPrices(showroomId: string, request: PricesRequest): Promise<ShowroomPrices>;
  /** Showrooms near a pincode, whatever they sell; the nearest first. */
  listNearby(request: { pincode: string; radiusKm: number }): Promise<ShowroomNearby[]>;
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
/** At most this many showrooms on the list of those near a buyer. */
const MAX_NEARBY = 100;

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

  async getPrices(showroomId: string, request: PricesRequest): Promise<ShowroomPrices> {
    const asOf = todayInIndia(this.clock());
    const [showroom, origin] = await Promise.all([
      this.repository.findShowroom(showroomId),
      this.repository.findPincodeLocation(request.pincode),
    ]);
    if (!showroom) throw new ShowroomNotFoundError(showroomId);
    const distance = origin && Math.round(distanceKm(origin, showroom.location) * 10) / 10;
    const page = { showroom, distanceKm: distance, asOf };
    // Road tax and prices are a state's own: across the border these aren't the buyer's prices.
    const there = await this.repository.findPincodeLocation(showroom.pincode);
    if (origin && there && origin.stateCode !== there.stateCode) return { ...page, prices: [] };

    const quotes = Map.groupBy(
      await this.repository.findCurrentOffers(showroomId, asOf),
      (offer) => offer.variantId,
    );
    const prices = await Promise.all(
      [...quotes].map(([variantId, offers]) =>
        this.priceFor(showroom, offers, { ...request, variantId }),
      ),
    );
    return {
      ...page,
      prices: prices
        .filter((price) => price !== null)
        .sort((a, b) => a.evaluation.payable - b.evaluation.payable),
    };
  }

  async listNearby(request: { pincode: string; radiusKm: number }): Promise<ShowroomNearby[]> {
    const origin = await this.repository.findPincodeLocation(request.pincode);
    if (!origin) throw new PincodeNotLocatedError(request.pincode);
    const asOf = todayInIndia(this.clock());
    const { radiusKm } = request;
    return this.repository.findNearby({ origin, radiusKm, asOf, limit: MAX_NEARBY });
  }

  /** The quote for one car this buyer sees, as the comparison picks it; null if we can't price it. */
  private async priceFor(
    showroom: Showroom,
    offers: ShowroomOffer[],
    request: PricesRequest & { variantId: string },
  ): Promise<ShowroomPrices["prices"][number] | null> {
    const { ownerType } = request;
    const fairs = await this.fairPrices.calculateByOwner(request).catch((error: unknown) => {
      if (error instanceof DomainError) return null;
      throw error;
    });
    const fair = fairs?.[ownerType];
    const usable = offers.filter((offer) => fairs?.[offer.ownerType]);
    const kind = (offer: ShowroomOffer) => OWNER_TYPES.indexOf(offer.ownerType);
    const offer =
      usable.find((candidate) => candidate.ownerType === ownerType) ??
      usable.sort((a, b) => kind(a) - kind(b))[0];
    if (!fairs || !fair || !offer) return null;
    const { charges, adjustment } = adjustFor(offer, chargeDifferences(fairs, ownerType));
    const audit = this.auditLines(charges, fair);
    const evaluation = evaluateOffer({ ...offer, charges }, audit, fair, fair.asOf);
    return { showroom, offer, adjustment, evaluation, fair: fair.onRoad };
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
