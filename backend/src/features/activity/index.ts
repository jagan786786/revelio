/**
 * FEATURE: activity. The log of what admins changed (activity:read, admin network).
 * Read-only: each feature records its own changes with `recordActivity()` (shared/activity).
 */
import { z } from "zod";
import { ACTIVITY_ENTITIES } from "../../shared/activity/record-activity.js";
import { cacheControl } from "../../shared/http/cache.js";
import { defineFeature } from "../../shared/http/feature.js";
import { toPage } from "../../shared/http/paging.js";
import { ok } from "../../shared/http/reply.js";
import { parseOrThrow } from "../../shared/validation/parse.js";
import type { ActivityRepository } from "./repositories/activity.repository.js";

export {
  PostgresActivityRepository,
  type ActivityRepository,
} from "./repositories/activity.repository.js";

export type ActivityDependencies = { activityRepository: ActivityRepository };

const PAGE_SIZE = 50;
const ACCESS = { permission: "activity:read", network: "admin" } as const;

const activityQuery = z.object({
  entity: z.enum(ACTIVITY_ENTITIES).optional(),
  entityId: z.string().min(1).max(100).optional(),
  after: z.coerce.number().int().positive().optional(),
});

export const activityFeature = defineFeature<ActivityDependencies>({
  name: "activity",
  register: (app, { activityRepository }) => {
    app.get("/v1/admin/activity", { config: { access: ACCESS } }, async (request, reply) => {
      const query = parseOrThrow(activityQuery, request.query);
      const found = await activityRepository.list(
        { entity: query.entity ?? null, entityId: query.entityId ?? null },
        query.after ?? null,
        PAGE_SIZE + 1,
      );
      const page = toPage(found, PAGE_SIZE);
      return ok(reply, { data: page.items, nextAfter: page.nextAfter }, cacheControl.private);
    });
  },
});
