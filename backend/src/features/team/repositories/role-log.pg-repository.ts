import type { Pool } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import type { OpenRoleChange, RoleChange, RoleLog, RoleOutcome } from "./role-log.repository.js";

const REQUESTED = "team_member.role_requested";

const SQL_CLOSE = `
  UPDATE admin_activity SET action = $2 WHERE id = $1 AND action = '${REQUESTED}'`;

const SQL_OPEN = `
  SELECT a.id, a.entity_id AS "userId",
         EXISTS (SELECT 1 FROM admin_activity later
                  WHERE later.entity_type = 'team_member' AND later.entity_id = a.entity_id
                    AND later.id > a.id) AS overtaken
    FROM admin_activity a
   WHERE a.entity_type = 'team_member' AND a.action = '${REQUESTED}'
     AND a.created_at < now() - make_interval(mins => $1)
   ORDER BY a.id`;

/** Ids only: a name or email here would outlive the person's account. */
export class ActivityRoleLog implements RoleLog {
  constructor(private readonly pool: Pool) {}

  begin({ by, userId, from, to }: RoleChange): Promise<number> {
    return withTransaction(this.pool, (client) =>
      recordActivity(client, {
        by,
        action: REQUESTED,
        entity: "team_member",
        entityId: userId,
        details: { from, to },
      }),
    );
  }

  async close(id: number, outcome: RoleOutcome): Promise<void> {
    await this.pool.query(SQL_CLOSE, [id, `team_member.role_${outcome}`]);
  }

  async openFor(minutes: number): Promise<OpenRoleChange[]> {
    const { rows } = await this.pool.query<OpenRoleChange>(SQL_OPEN, [minutes]);
    return rows;
  }
}
