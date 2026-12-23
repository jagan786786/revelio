/** REPOSITORY (interface + Postgres): reads the activity log. Features write it themselves. */
import type { Pool } from "pg";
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

const SQL_LIST = `
  SELECT id, created_by AS by, action, entity_type AS entity, entity_id AS "entityId", details,
         created_at AS at
    FROM admin_activity
   WHERE ($1::text IS NULL OR entity_type = $1)
     AND ($2::text IS NULL OR entity_id = $2)
     AND ($3::bigint IS NULL OR id < $3)
   ORDER BY id DESC
   LIMIT $4`;

export class PostgresActivityRepository implements ActivityRepository {
  constructor(private readonly pool: Pool) {}

  async list(
    filter: ActivityFilter,
    after: number | null,
    limit: number,
  ): Promise<ActivityEntry[]> {
    const { rows } = await this.pool.query<ActivityEntry>(SQL_LIST, [
      filter.entity,
      filter.entityId,
      after,
      limit,
    ]);
    return rows;
  }
}
