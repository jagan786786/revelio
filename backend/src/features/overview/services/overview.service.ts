import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";

import type { IsoDate } from "../../../shared/utils/types.js";
import type { OverviewRepository, UnpricedCase } from "../repositories/overview.repository.js";

const SHOWN = 5;

export class OverviewService {
  constructor(
    private readonly repository: OverviewRepository,
    private readonly quoteAge: { oldAfterDays: number; hiddenAfterDays: number },
    /** Cars our tax rules can't price for every buyer (the tax-rules feature). */
    private readonly findUnpriced: (today: IsoDate) => Promise<UnpricedCase[]>,
    private readonly clock: Clock = systemClock,
  ) {}
  async get() {
    const today = todayInIndia(this.clock());
    const overview = await this.repository.get(today, this.quoteAge);
    const unpriced = await this.findUnpriced(today);
    const casesWithoutRule = { total: unpriced.length, items: unpriced.slice(0, SHOWN) };
    return { ...overview, casesWithoutRule, quoteAge: this.quoteAge };
  }
}
