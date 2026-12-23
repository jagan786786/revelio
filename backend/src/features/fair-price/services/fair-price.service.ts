import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import type {
  FairPrice,
  FairPriceRequest,
  IsoDate,
  Variant,
  NewExShowroomPrice,
  PublishedExShowroomPrice,
} from "../models/fair-price.model.js";
import { assertStartsSoonEnough } from "../../../shared/domain/admin-entry.js";
import { calculateFairPrice } from "../engine/pricing-engine.js";
import {
  InsuranceBandMissingError,
  PincodeNotServedError,
  PriceNotAvailableError,
  VariantNotFoundError,
} from "../errors/fair-price.errors.js";
import { assertUsualPrice, firstPrice } from "./price-record.service.js";
import type { FairPriceRepository } from "../repositories/fair-price.repository.js";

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

  async calculate(
    request: Omit<FairPriceRequest, "asOf"> & { asOf?: IsoDate | undefined },
  ): Promise<FairPrice> {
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

    return calculateFairPrice({
      variant,
      location,
      ownerType: request.ownerType,
      paymentMode: request.paymentMode,
      asOf,
      exShowroom,
      rules,
      insurance,
    });
  }

  /**
   * Refuses a start date far ahead. Asks to confirm an amount far from the current one, a car's
   * first price (there is nothing to compare it with) and a start in the past.
   */
  async publishExShowroomPrice(
    price: NewExShowroomPrice,
    { confirmUnusual = false } = {},
  ): Promise<PublishedExShowroomPrice> {
    assertStartsSoonEnough(price.effectiveFrom, this.clock());
    if (!confirmUnusual) {
      const { variantId, stateCode, effectiveFrom } = price;
      const last = await this.repository.findExShowroomPrice(variantId, stateCode, effectiveFrom);
      assertUsualPrice(price, last, todayInIndia(this.clock()));
      if (!last) throw firstPrice(price.amount);
    }
    return this.repository.publishExShowroomPrice(price);
  }
}
