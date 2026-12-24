import type {
  ExShowroomPrice,
  InsuranceBand,
  IsoDate,
  Location,
  TaxRule,
  Variant,
} from "../models/fair-price.model.js";

/** Reads needed to price a purchase on a given date. */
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
}
