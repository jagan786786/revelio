import { paise } from "../../../shared/utils/money.js";
import type {
  ExShowroomPrice,
  InsuranceBand,
  IsoDate,
  Location,
  TaxRule,
  Variant,
  NewExShowroomPrice,
  PriceCheck,
  PublishedExShowroomPrice,
} from "../models/fair-price.model.js";
import { PriceVersionConflictError, VariantNotFoundError } from "../errors/fair-price.errors.js";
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

  listTaxRules(_location: Location, asOf: IsoDate): Promise<TaxRule[]> {
    this.calls.push(`listTaxRules:${asOf}`);
    return Promise.resolve(this.rules);
  }

  findInsuranceBand(stateCode: string, asOf: IsoDate): Promise<InsuranceBand | null> {
    this.calls.push(`findInsuranceBand:${stateCode}:${asOf}`);
    return Promise.resolve(this.insurance);
  }

  // async, so a refusal by `check` rejects as it does in Postgres.
  async publishExShowroomPrice(
    input: NewExShowroomPrice,
    check: PriceCheck,
  ): Promise<PublishedExShowroomPrice> {
    if (!this.variants.some((variant) => variant.id === input.variantId)) {
      return Promise.reject(new VariantNotFoundError(input.variantId));
    }
    const open = this.prices.find(
      (stored) =>
        stored.variantId === input.variantId &&
        stored.stateCode === input.stateCode &&
        stored.validTo === null,
    );
    if (open && open.validFrom >= input.effectiveFrom) {
      return Promise.reject(
        new PriceVersionConflictError(`The current price already starts on ${open.validFrom}.`),
      );
    }
    check(open ? { amount: open.amount, validFrom: open.validFrom } : null);
    if (open) open.validTo = input.effectiveFrom;
    const created = {
      ...price(this.prices.length + 1, input.variantId, input.amount),
      stateCode: input.stateCode,
      validFrom: input.effectiveFrom,
      source: input.source,
    };
    this.prices.push(created);
    return Promise.resolve({
      id: created.id,
      variantId: created.variantId,
      stateCode: created.stateCode,
      amount: created.amount,
      validFrom: created.validFrom,
      supersededId: open?.id ?? null,
    });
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
