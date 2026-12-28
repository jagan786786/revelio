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
  /** Every active car with a price in this state, by car id. */
  listExShowroomPrices(stateCode: string, asOf: IsoDate): Promise<Map<string, ExShowroomPrice>>;
  /** What buyers compare besides the price, by car id; a car without any is left out. */
  listCarDetails(): Promise<Map<string, CarDetails>>;
  /** The photo of its model, by car id; a car without one is left out. */
  listCarPhotos(): Promise<Map<string, CarPhoto>>;
  /** Rules valid on `asOf` for the country, the location's state and its RTO. */
  listTaxRules(
    location: Pick<Location, "stateCode" | "rtoCode">,
    asOf: IsoDate,
  ): Promise<TaxRule[]>;
  findInsuranceBand(stateCode: string, asOf: IsoDate): Promise<InsuranceBand | null>;
}
