import type {
  IsoDate,
  NewExShowroomPrice,
  PriceCheck,
  PublishedExShowroomPrice,
} from "../models/price.model.js";
import { PriceVersionConflictError, VariantNotFoundError } from "../errors/price.errors.js";
import type { ExShowroomPrice, Variant } from "../../../shared/domain/pricing.js";
import type { PricePublisher } from "../repositories/price-record.repository.js";

type StoredPrice = ExShowroomPrice & {
  id: number;
  variantId: string;
  stateCode: string;
  validTo: IsoDate | null;
};

export class InMemoryPublisher implements PricePublisher {
  constructor(private readonly data: { variants: Variant[]; prices: StoredPrice[] }) {}
  // async, so a refusal by `check` rejects as it does in Postgres.
  async publishExShowroomPrice(
    input: NewExShowroomPrice,
    check: PriceCheck,
  ): Promise<PublishedExShowroomPrice> {
    if (!this.data.variants.some((variant) => variant.id === input.variantId)) {
      return Promise.reject(new VariantNotFoundError(input.variantId));
    }
    const open = this.data.prices.find(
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
    check(
      open ? { amount: open.amount, validFrom: open.validFrom, version: String(open.id) } : null,
    );
    if (open) open.validTo = input.effectiveFrom;
    const created = {
      id: this.data.prices.length + 1,
      variantId: input.variantId,
      amount: input.amount,
      validTo: null,
      stateCode: input.stateCode,
      validFrom: input.effectiveFrom,
      source: input.source,
    };
    this.data.prices.push(created);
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
