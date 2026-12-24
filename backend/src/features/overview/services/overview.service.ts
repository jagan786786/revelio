import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";

import type { OverviewRepository } from "../repositories/overview.repository.js";

export class OverviewService {
  constructor(
    private readonly repository: OverviewRepository,
    private readonly quoteAge: { oldAfterDays: number; hiddenAfterDays: number },
    private readonly clock: Clock = systemClock,
  ) {}
  async get() {
    const overview = await this.repository.get(todayInIndia(this.clock()), this.quoteAge);
    return { ...overview, quoteAge: this.quoteAge };
  }
}
