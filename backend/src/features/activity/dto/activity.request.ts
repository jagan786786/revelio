import { z } from "zod";
import { ACTIVITY_ENTITIES } from "../../../shared/activity/record-activity.js";

export const activityQuery = z.object({
  entity: z.enum(ACTIVITY_ENTITIES).optional(),
  entityId: z.string().min(1).max(100).optional(),
  after: z.coerce.number().int().positive().optional(),
});
