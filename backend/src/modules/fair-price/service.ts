import type { FairPrice, FairPriceRequest, IsoDate, Variant } from "./domain.js";
import { calculateFairPrice } from "./engine.js";
import {
  InsuranceBandMissingError,
  PincodeNotServedError,
  PriceNotAvailableError,
  VariantNotFoundError,
} from "./errors.js";
import type {
  FairPriceRepository,
  NewExShowroomPrice,
  PublishedExShowroomPrice,
} from "./repository.js";

export type Clock = () => Date;

/**
 * Use cases of the fair-price module. Loads what the engine needs, runs it, and turns
 * missing data into specific errors. No SQL here and no HTTP: those live in the repository
 * and the routes.
 */
export class FairPriceService {
  constructor(
    private readonly repository: FairPriceRepository,
    private readonly clock: Clock = () => new Date(),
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

  publishExShowroomPrice(price: NewExShowroomPrice): Promise<PublishedExShowroomPrice> {
    return this.repository.publishExShowroomPrice(price);
  }
}

const indiaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Today's date in India. Servers run in UTC, and between midnight and 05:30 IST the UTC
 * date is still yesterday, which would price a buyer's quote against the wrong day.
 */
export function todayInIndia(now: Date): IsoDate {
  return indiaDate.format(now); // en-CA formats as YYYY-MM-DD
}

/**
 * Whole seconds from `now` until `date` ends in India (midnight IST, which is UTC+05:30
 * all year). 0 once the day is over.
 */
export function secondsLeftInIndiaDay(date: IsoDate, now: Date): number {
  const endOfDay = Date.parse(`${date}T00:00:00+05:30`) + 24 * 60 * 60 * 1000;
  return Math.max(0, Math.floor((endOfDay - now.getTime()) / 1000));
}
