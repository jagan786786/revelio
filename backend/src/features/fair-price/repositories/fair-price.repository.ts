import type {
  ExShowroomPrice,
  InsuranceBand,
  IsoDate,
  Location,
  TaxRule,
  NewExShowroomPrice,
  PriceCheck,
  PublishedExShowroomPrice,
  Variant,
} from "../models/fair-price.model.js";

/**
 * REPOSITORY (interface): everything the fair-price feature reads from or writes to
 * storage. The service depends on this interface, not on Postgres, so it can be tested with an in-memory fake and the
 * storage can change without touching business logic.
 */
export interface FairPriceRepository {
  listActiveVariants(): Promise<Variant[]>;
  findActiveVariant(variantId: string): Promise<Variant | null>;
  findLocation(pincode: string): Promise<Location | null>;
  findExShowroomPrice(
    variantId: string,
    stateCode: string,
    asOf: IsoDate,
  ): Promise<ExShowroomPrice | null>;
  /** Rules valid on `asOf` for the country, the location's state and its RTO. */
  listTaxRules(
    location: Pick<Location, "stateCode" | "rtoCode">,
    asOf: IsoDate,
  ): Promise<TaxRule[]>;
  findInsuranceBand(stateCode: string, asOf: IsoDate): Promise<InsuranceBand | null>;
  /**
   * Starts a new price version on `effectiveFrom` and ends the open one the day before,
   * atomically. Throws PriceVersionConflictError if the open version starts on or after
   * `effectiveFrom`, and VariantNotFoundError if the variant doesn't exist. `check` may refuse.
   */
  publishExShowroomPrice(
    price: NewExShowroomPrice,
    check: PriceCheck,
  ): Promise<PublishedExShowroomPrice>;
}
