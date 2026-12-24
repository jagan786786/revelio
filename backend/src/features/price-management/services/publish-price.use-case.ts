import { systemClock, type Clock } from "../../../shared/utils/time.js";
import type { NewExShowroomPrice, PublishedExShowroomPrice } from "../models/price.model.js";
import { priceCheck, type Confirmation } from "./price-policy.js";
import type { PricePublisher } from "../repositories/price-record.repository.js";

export class PublishPrice {
  constructor(
    private readonly repository: PricePublisher,
    private readonly clock: Clock = systemClock,
  ) {}
  /**
   * Refuses a start date far ahead. Asks to confirm an amount far from the current one, a car's
   * first price (there is nothing to compare it with) and a start in the past.
   */
  async execute(
    price: NewExShowroomPrice,
    { confirmUnusual = false, reviewedWarning }: Partial<Confirmation> = {},
  ): Promise<PublishedExShowroomPrice> {
    const now = this.clock();
    return this.repository.publishExShowroomPrice(
      price,
      priceCheck(price, { now, confirmUnusual, reviewedWarning }),
    );
  }
}
