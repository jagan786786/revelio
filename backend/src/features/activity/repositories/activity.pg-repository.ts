import type { Pool } from "pg";
import type { ActivityEntry, ActivityFilter, ActivityRepository } from "./activity.repository.js";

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
