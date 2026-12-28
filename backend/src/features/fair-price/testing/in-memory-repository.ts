import type { CarPhoto } from "../../../shared/domain/car-photo.js";
import type { CarDetails } from "../../../shared/domain/car-details.js";
import { paise } from "../../../shared/utils/money.js";
import type {
  ExShowroomPrice,
  InsuranceBand,
  IsoDate,
  Location,
  TaxRule,
  Variant,
} from "../models/fair-price.model.js";
import type { FairPriceRepository } from "../repositories/fair-price.repository.js";
import { insuranceBand, kondapur, nexonEv, telanganaRules, thar } from "./fixtures.js";

type StoredPrice = ExShowroomPrice & {
  id: number;
  variantId: string;
  stateCode: string;
  validTo: IsoDate | null;
};

/** A fake repository holding the same data as the seed, for service and route tests. */
export class InMemoryFairPriceRepository implements FairPriceRepository {
  variants: Variant[] = [thar, nexonEv];
  locations: Location[] = [kondapur];
  rules: TaxRule[] = telanganaRules;
  insurance: InsuranceBand | null = insuranceBand;
  prices: StoredPrice[] = [price(1, thar.id, 152_500_000), price(2, nexonEv.id, 139_900_000)];
  /** Every call, so tests can assert what the service asked for. */
  readonly calls: string[] = [];

  listActiveVariants(): Promise<Variant[]> {
    this.calls.push("listActiveVariants");
    return Promise.resolve(this.variants);
  }

  findActiveVariant(variantId: string): Promise<Variant | null> {
    this.calls.push(`findActiveVariant:${variantId}`);
    return Promise.resolve(this.variants.find((variant) => variant.id === variantId) ?? null);
  }

  findLocation(pincode: string): Promise<Location | null> {
    this.calls.push(`findLocation:${pincode}`);
    return Promise.resolve(this.locations.find((location) => location.pincode === pincode) ?? null);
  }

  findExShowroomPrice(
    variantId: string,
    stateCode: string,
    asOf: IsoDate,
  ): Promise<ExShowroomPrice | null> {
    this.calls.push(`findExShowroomPrice:${variantId}:${stateCode}:${asOf}`);
    const match = this.prices.find(
      (stored) =>
        stored.variantId === variantId &&
        stored.stateCode === stateCode &&
        stored.validFrom <= asOf &&
        (stored.validTo === null || asOf < stored.validTo),
    );
    return Promise.resolve(
      match ? { amount: match.amount, source: match.source, validFrom: match.validFrom } : null,
    );
  }

  async listExShowroomPrices(
    stateCode: string,
    asOf: IsoDate,
  ): Promise<Map<string, ExShowroomPrice>> {
    const found = new Map<string, ExShowroomPrice>();
    for (const { id } of this.variants) {
      const price = await this.findExShowroomPrice(id, stateCode, asOf);
      if (price) found.set(id, price);
    }
    return found;
  }

  carDetails = new Map<string, CarDetails>();
  listCarDetails(): Promise<Map<string, CarDetails>> {
    return Promise.resolve(this.carDetails);
  }
  listCarPhotos(): Promise<Map<string, CarPhoto>> {
    return Promise.resolve(new Map<string, CarPhoto>());
  }

  listTaxRules(_location: Location, asOf: IsoDate): Promise<TaxRule[]> {
    this.calls.push(`listTaxRules:${asOf}`);
    return Promise.resolve(this.rules);
  }

  findInsuranceBand(stateCode: string, asOf: IsoDate): Promise<InsuranceBand | null> {
    this.calls.push(`findInsuranceBand:${stateCode}:${asOf}`);
    return Promise.resolve(this.insurance);
  }
}

function price(id: number, variantId: string, amountPaise: number): StoredPrice {
  return {
    id,
    variantId,
    stateCode: "TG",
    amount: paise(amountPaise),
    source: "test price list",
    validFrom: "2026-01-01",
    validTo: null,
  };
}
