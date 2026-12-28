import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { OWNER_TYPES, type OwnerType } from "../../../shared/domain/purchase.js";
import { DomainError } from "../../../shared/errors/problem.js";
import type {
  BudgetMatch,
  BudgetMatches,
  BudgetRequest,
  CarOnSale,
  CarsOnSale,
  CarsRequest,
  FairPrice,
  FairPriceRequest,
  IsoDate,
  Variant,
} from "../models/fair-price.model.js";
import { calculateFairPrice } from "../engine/pricing-engine.js";
import {
  InsuranceBandMissingError,
  PincodeNotServedError,
  PriceNotAvailableError,
  VariantNotFoundError,
} from "../errors/fair-price.errors.js";
import type { FairPriceRepository } from "../repositories/fair-price.repository.js";

/** Null when our rules can't price it; any other error is passed on. */
function priceOrNull<T>(calculate: () => T): T | null {
  try {
    return calculate();
  } catch (error) {
    if (error instanceof DomainError) return null;
    throw error;
  }
}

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
      const price = priceOrNull(() => calculateFairPrice({ ...input, ownerType }));
      if (price) prices[ownerType] = price;
    }
    return prices;
  }

  /** Every car with a price here, cheapest first, with what else a buyer compares. */
  async listCars(request: CarsRequest): Promise<CarsOnSale> {
    const [{ asOf, location, priced }, details, photos] = await Promise.all([
      this.priceEveryCar(request),
      this.repository.listCarDetails(),
      this.repository.listCarPhotos(),
    ]);
    const cars = priced.map((car) => ({
      ...car,
      details: details.get(car.variant.id) ?? null,
      photo: photos.get(car.variant.id) ?? null,
    }));
    return { asOf, location, cars };
  }

  /** Cars whose on-road price here is, or may be, within a budget; cheapest first. */
  async matchBudget({ budget, ...request }: BudgetRequest): Promise<BudgetMatches> {
    const { asOf, priced } = await this.priceEveryCar(request);
    const matches: BudgetMatch[] = priced
      .filter(({ onRoad }) => onRoad.low <= budget)
      .map(({ variant, onRoad, priceFrom }) => {
        const fit = onRoad.high <= budget ? "full" : "partial";
        return { variant, onRoad, fit, priceFrom };
      });
    return { asOf, matches };
  }

  /**
   * Rules, insurance and all prices are read once, however many cars there are. A car we can't
   * price is left out.
   */
  private async priceEveryCar({ pincode, ownerType, paymentMode }: CarsRequest) {
    const asOf = todayInIndia(this.clock());
    const location = await this.repository.findLocation(pincode);
    if (location === null) throw new PincodeNotServedError(pincode);
    const [variants, prices, rules, insurance] = await Promise.all([
      this.repository.listActiveVariants(),
      this.repository.listExShowroomPrices(location.stateCode, asOf),
      this.repository.listTaxRules(location, asOf),
      this.repository.findInsuranceBand(location.stateCode, asOf),
    ]);
    if (insurance === null) throw new InsuranceBandMissingError(location.stateCode, asOf);
    const priced: Omit<CarOnSale, "details" | "photo">[] = [];
    for (const variant of variants) {
      const price = prices.get(variant.id);
      if (!price) continue;
      const common = { variant, location, ownerType, paymentMode, asOf, rules, insurance };
      const onRoad = priceOrNull(() => calculateFairPrice({ ...common, exShowroom: price }).onRoad);
      if (onRoad === null) continue;
      priced.push({ variant, exShowroom: price.amount, onRoad, priceFrom: price.validFrom });
    }
    priced.sort((a, b) => a.onRoad.low - b.onRoad.low);
    return { asOf, location, priced };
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
