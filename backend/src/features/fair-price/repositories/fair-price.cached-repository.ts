/**
 * DECORATOR: a FairPriceRepository that caches reference data in memory and passes
 * everything else to the repository it wraps.
 *
 *   new CachedFairPriceRepository(new PostgresFairPriceRepository(pool), { ttlMs: 60_000 })
 *
 * Same interface, so the service can't tell the difference. A price request then usually
 * costs one database query (the ex-showroom price) instead of five.
 *
 * What is cached and why it is safe:
 *   each car once found, locations, tax rules, insurance bands. They change only through
 *   migrations and the seed (deploys), never through the API, so no request can make them
 *   stale. A deploy restarts the processes, and `ttlMs` bounds staleness for a seed run in
 *   between.
 *
 * What is never cached:
 *   what admins change through the API at any time: the LIST of cars, "no such car" answers,
 *   ex-showroom prices, and the publish itself. Reading them fresh keeps "add a car, then see
 *   it" and "publish, then price" correct at once, on every process (each has its own cache,
 *   so clearing this one would not have been enough).
 */
import { TtlCache } from "../../../shared/cache/ttl-cache.js";
import type {
  ExShowroomPrice,
  InsuranceBand,
  IsoDate,
  Location,
  NewExShowroomPrice,
  PublishedExShowroomPrice,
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
  private readonly variants: TtlCache<string, Variant | null>;
  private readonly locations: TtlCache<string, Location | null>;
  private readonly rules: TtlCache<string, TaxRule[]>;
  private readonly insurance: TtlCache<string, InsuranceBand | null>;

  constructor(
    private readonly inner: FairPriceRepository,
    options: CachedRepositoryOptions,
  ) {
    const cacheOptions = {
      ttlMs: options.ttlMs,
      maxEntries: options.maxEntries ?? 5_000,
      ...(options.now ? { now: options.now } : {}),
    };
    this.variants = new TtlCache({ ...cacheOptions, keep: (variant) => variant !== null });
    this.locations = new TtlCache(cacheOptions);
    this.rules = new TtlCache(cacheOptions);
    this.insurance = new TtlCache(cacheOptions);
  }

  /** Never cached: admins add cars through the API. */
  listActiveVariants(): Promise<Variant[]> {
    return this.inner.listActiveVariants();
  }

  findActiveVariant(variantId: string): Promise<Variant | null> {
    return this.variants.getOrLoad(variantId, () => this.inner.findActiveVariant(variantId));
  }

  findLocation(pincode: string): Promise<Location | null> {
    return this.locations.getOrLoad(pincode, () => this.inner.findLocation(pincode));
  }

  listTaxRules(location: Location, asOf: IsoDate): Promise<TaxRule[]> {
    // The query depends only on the state, the RTO and the date.
    const key = `${location.stateCode}|${location.rtoCode}|${asOf}`;
    return this.rules.getOrLoad(key, () => this.inner.listTaxRules(location, asOf));
  }

  findInsuranceBand(stateCode: string, asOf: IsoDate): Promise<InsuranceBand | null> {
    return this.insurance.getOrLoad(`${stateCode}|${asOf}`, () =>
      this.inner.findInsuranceBand(stateCode, asOf),
    );
  }

  /** Never cached: admins change prices through the API. */
  findExShowroomPrice(
    variantId: string,
    stateCode: string,
    asOf: IsoDate,
  ): Promise<ExShowroomPrice | null> {
    return this.inner.findExShowroomPrice(variantId, stateCode, asOf);
  }

  publishExShowroomPrice(price: NewExShowroomPrice): Promise<PublishedExShowroomPrice> {
    return this.inner.publishExShowroomPrice(price);
  }
}
