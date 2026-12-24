import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { OWNER_TYPES, type OwnerType } from "../../../shared/domain/purchase.js";
import { DomainError } from "../../../shared/errors/problem.js";
import type { FairPrice, FairPriceRequest, IsoDate, Variant } from "../models/fair-price.model.js";
import { calculateFairPrice } from "../engine/pricing-engine.js";
import {
  InsuranceBandMissingError,
  PincodeNotServedError,
  PriceNotAvailableError,
  VariantNotFoundError,
} from "../errors/fair-price.errors.js";
import type { FairPriceRepository } from "../repositories/fair-price.repository.js";

type Request = Omit<FairPriceRequest, "asOf"> & { asOf?: IsoDate | undefined };

/**
 * SERVICE layer: the fair-price use cases. Loads what the engine needs from the
 * repository, runs the engine, and turns missing data into specific errors.
 * No SQL (that is the repository) and no HTTP (that is the controller).
 */
export class FairPriceService {
  constructor(
    private readonly repository: FairPriceRepository,
    private readonly clock: Clock = systemClock,
  ) {}

  listVariants(): Promise<Variant[]> {
    return this.repository.listActiveVariants();
  }

  async calculate(request: Request): Promise<FairPrice> {
    return calculateFairPrice({ ...(await this.load(request)), ownerType: request.ownerType });
  }

  /**
   * The same car, place and day for every kind of buyer, read once. Fails like calculate() if the
   * one asked for can't be priced; another kind that can't be is left out.
   */
  async calculateByOwner(request: Request): Promise<Partial<Record<OwnerType, FairPrice>>> {
    const input = await this.load(request);
    const prices: Partial<Record<OwnerType, FairPrice>> = {
      [request.ownerType]: calculateFairPrice({ ...input, ownerType: request.ownerType }),
    };
    for (const ownerType of OWNER_TYPES) {
      if (prices[ownerType]) continue;
      try {
        prices[ownerType] = calculateFairPrice({ ...input, ownerType });
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
      }
    }
    return prices;
  }

  private async load(request: Request) {
    const asOf = request.asOf ?? todayInIndia(this.clock());

    const [variant, location] = await Promise.all([
      this.repository.findActiveVariant(request.variantId),
      this.repository.findLocation(request.pincode),
    ]);
    if (variant === null) throw new VariantNotFoundError(request.variantId);
    if (location === null) throw new PincodeNotServedError(request.pincode);

    const [exShowroom, rules, insurance] = await Promise.all([
      this.repository.findExShowroomPrice(variant.id, location.stateCode, asOf),
      this.repository.listTaxRules(location, asOf),
      this.repository.findInsuranceBand(location.stateCode, asOf),
    ]);
    if (exShowroom === null) throw new PriceNotAvailableError(variant.id, location.stateCode, asOf);
    if (insurance === null) throw new InsuranceBandMissingError(location.stateCode, asOf);

    return {
      variant,
      location,
      paymentMode: request.paymentMode,
      asOf,
      exShowroom,
      rules,
      insurance,
    };
  }
}
