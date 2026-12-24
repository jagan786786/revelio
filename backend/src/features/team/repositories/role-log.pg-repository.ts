import type { Pool } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import type { Role } from "../../../shared/auth/token-verifier.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import type { RoleLog, RoleChange } from "./role-log.repository.js";
// One row for each change, whether it needed one try or several.
const SQL_FINISH = `
  UPDATE admin_activity SET action = 'team_member.role_changed'
   WHERE id = (SELECT id FROM admin_activity
                WHERE entity_type = 'team_member' AND entity_id = $1
                ORDER BY id DESC LIMIT 1)
     AND action = 'team_member.role_requested' AND details->>'to' = $2`;

/** Ids only: a name or email here would outlive the person's account. */
export class ActivityRoleLog implements RoleLog {
  constructor(private readonly pool: Pool) {}

  begin({ by, userId, from, to }: RoleChange): Promise<void> {
    return withTransaction(this.pool, (client) =>
      recordActivity(client, {
        by,
        action: "team_member.role_requested",
        entity: "team_member",
        entityId: userId,
        details: { from, to },
      }),
    );
  }

  async finish(userId: string, to: Role): Promise<void> {
    await this.pool.query(SQL_FINISH, [userId, to]);
  }
}
