/** REPOSITORY: reads the activity log. Features write it themselves. */
import type { ActivityEntity } from "../../../shared/activity/record-activity.js";

export type ActivityEntry = {
  id: number;
  by: string;
  action: string;
  entity: ActivityEntity;
  entityId: string;
  details: Record<string, unknown>;
  at: Date;
};

export type ActivityFilter = { entity: ActivityEntity | null; entityId: string | null };

export interface ActivityRepository {
  /** Newest first; `after` is the last id already shown (null = from the top). */
  list(filter: ActivityFilter, after: number | null, limit: number): Promise<ActivityEntry[]>;
}
