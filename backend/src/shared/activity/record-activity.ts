/**
 * ACTIVITY LOG: who changed what, for the admin "Activity" page.
 *
 *   await withTransaction(pool, async (client) => {
 *     await client.query("UPDATE showrooms …");
 *     await recordActivity(client, { by, action: "showroom.updated", … });
 *   });
 *
 * Written on the caller's transaction, so a change and its record are saved together or not
 * at all. Put ids and business values in `details`, never a buyer's personal data.
 */
import type { PoolClient } from "pg";

export const ACTIVITY_ENTITIES = [
  "price",
  "quote",
  "showroom",
  "car",
  "enquiry",
  "area",
  "tax_rule",
  "insurance_band",
  "team_member",
] as const;
export type ActivityEntity = (typeof ACTIVITY_ENTITIES)[number];

export type Activity = {
  /** The staff member: a Clerk user id. */
  by: string;
  /** "price.published", "showroom.updated"… */
  action: `${ActivityEntity}.${string}`;
  entity: ActivityEntity;
  entityId: string | number;
  details?: Record<string, unknown>;
};

const SQL_RECORD = `
  INSERT INTO admin_activity (created_by, action, entity_type, entity_id, details)
  VALUES ($1, $2, $3, $4, $5::jsonb)`;

export async function recordActivity(client: PoolClient, activity: Activity): Promise<void> {
  await client.query(SQL_RECORD, [
    activity.by,
    activity.action,
    activity.entity,
    String(activity.entityId),
    JSON.stringify(activity.details ?? {}),
  ]);
}
