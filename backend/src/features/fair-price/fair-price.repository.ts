import type { Paise } from "../../shared/utils/money.js";
import type {
  ExShowroomPrice,
  InsuranceBand,
  IsoDate,
  Location,
  TaxRule,
  Variant,
} from "./fair-price.model.js";

export type NewExShowroomPrice = {
  variantId: string;
  stateCode: string;
  amount: Paise;
  effectiveFrom: IsoDate;
  source: string;
  sourceUrl: string | null;
  /** Who published it: a Clerk user id. */
  createdBy: string;
};

export type PublishedExShowroomPrice = {
  id: number;
  variantId: string;
  stateCode: string;
  amount: Paise;
  validFrom: IsoDate;
  /** The price this one replaced, now ending the day before `validFrom`. */
  supersededId: number | null;
};

/**
 * REPOSITORY (interface): everything the fair-price feature reads from or writes to storage. The service depends on
 * this interface, not on Postgres, so it can be tested with an in-memory fake and the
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
  listTaxRules(location: Location, asOf: IsoDate): Promise<TaxRule[]>;
  findInsuranceBand(stateCode: string, asOf: IsoDate): Promise<InsuranceBand | null>;
  /**
   * Starts a new price version on `effectiveFrom` and ends the open one the day before,
   * atomically. Throws PriceVersionConflictError if the open version starts on or after
   * `effectiveFrom`, and VariantNotFoundError if the variant doesn't exist.
   */
  publishExShowroomPrice(price: NewExShowroomPrice): Promise<PublishedExShowroomPrice>;
}
