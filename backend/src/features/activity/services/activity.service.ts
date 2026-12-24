import { toPage } from "../../../shared/http/paging.js";

const PAGE_SIZE = 50;

import type { ActivityRepository, ActivityFilter } from "../repositories/activity.repository.js";

export class ActivityService {
  constructor(private readonly repository: ActivityRepository) {}
  async list(filter: ActivityFilter, after: number | null) {
    const found = await this.repository.list(filter, after, PAGE_SIZE + 1);
    return toPage(found, PAGE_SIZE);
  }
}
