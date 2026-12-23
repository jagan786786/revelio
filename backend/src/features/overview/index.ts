/**
 * FEATURE: overview. The admin home page: what needs attention now (overview:read, admin
 * network). Read-only.
 */
import { cacheControl } from "../../shared/http/cache.js";
import { defineFeature } from "../../shared/http/feature.js";
import { ok } from "../../shared/http/reply.js";
import { systemClock, todayInIndia, type Clock } from "../../shared/utils/time.js";
import type { OverviewRepository } from "./repositories/overview.repository.js";

export { PostgresOverviewRepository } from "./repositories/overview.repository.js";

export type OverviewDependencies = {
  overviewRepository: OverviewRepository;
  quoteAge: { oldAfterDays: number; hiddenAfterDays: number };
  clock?: Clock | undefined;
};

export const overviewFeature = defineFeature<OverviewDependencies>({
  name: "overview",
  register: (app, { overviewRepository, quoteAge, clock = systemClock }) => {
    app.get(
      "/v1/admin/overview",
      { config: { access: { permission: "overview:read", network: "admin" } } },
      async (_request, reply) => {
        const overview = await overviewRepository.get(todayInIndia(clock()), quoteAge);
        return ok(reply, { ...overview, quoteAge }, cacheControl.private);
      },
    );
  },
});
