/**
 * DECORATOR: a FairPriceRepository that remembers where a pincode is (its RTO and state) and
 * passes everything else to the repository it wraps.
 *
 *   new CachedFairPriceRepository(new PostgresFairPriceRepository(pool), { ttlMs: 60_000 })
 *
 * Same interface, so the service can't tell the difference. Pincodes hardly ever change, and
 * looking one up is what the other queries wait for, so remembering it halves the wait.
 *
 * Everything else can be changed by an admin at any moment (cars, prices, tax rules, insurance)
 * and is read fresh, so a change is right at once on every process: each has its own cache, so
 * clearing this one would not be enough. "We don't cover this pincode" isn't remembered either,
 * so a pincode just added works at once. An EDITED pincode may take up to `ttlMs` to show.
 */
import { TtlCache } from "../../../shared/cache/ttl-cache.js";
import type { CarPhoto } from "../../../shared/domain/car-photo.js";
import type { CarDetails } from "../../../shared/domain/car-details.js";
import type {
  ExShowroomPrice,
  InsuranceBand,
  IsoDate,
  Location,
  TaxRule,
  Variant,
} from "../models/fair-price.model.js";
import type { FairPriceRepository } from "./fair-price.repository.js";

export type CachedRepositoryOptions = {
  ttlMs: number;
  /** Per kind of data. Default 5,000. */
  maxEntries?: number;
  now?: () => number;
};

export class CachedFairPriceRepository implements FairPriceRepository {
  private readonly locations: TtlCache<string, Location | null>;

  constructor(
    private readonly inner: FairPriceRepository,
    options: CachedRepositoryOptions,
  ) {
    const cacheOptions = {
      ttlMs: options.ttlMs,
      maxEntries: options.maxEntries ?? 5_000,
      ...(options.now ? { now: options.now } : {}),
    };
    this.locations = new TtlCache({ ...cacheOptions, keep: (location) => location !== null });
  }

  listActiveVariants(): Promise<Variant[]> {
    return this.inner.listActiveVariants();
  }

  findActiveVariant(variantId: string): Promise<Variant | null> {
    return this.inner.findActiveVariant(variantId);
  }

  findLocation(pincode: string): Promise<Location | null> {
    return this.locations.getOrLoad(pincode, () => this.inner.findLocation(pincode));
  }

  listTaxRules(
    location: Pick<Location, "stateCode" | "rtoCode">,
    asOf: IsoDate,
  ): Promise<TaxRule[]> {
    return this.inner.listTaxRules(location, asOf);
  }

  findInsuranceBand(stateCode: string, asOf: IsoDate): Promise<InsuranceBand | null> {
    return this.inner.findInsuranceBand(stateCode, asOf);
  }

  listExShowroomPrices(stateCode: string, asOf: IsoDate): Promise<Map<string, ExShowroomPrice>> {
    return this.inner.listExShowroomPrices(stateCode, asOf);
  }

  listCarDetails(): Promise<Map<string, CarDetails>> {
    return this.inner.listCarDetails();
  }

  listCarPhotos(): Promise<Map<string, CarPhoto>> {
    return this.inner.listCarPhotos();
  }

  findExShowroomPrice(
    variantId: string,
    stateCode: string,
    asOf: IsoDate,
  ): Promise<ExShowroomPrice | null> {
    return this.inner.findExShowroomPrice(variantId, stateCode, asOf);
  }
}
