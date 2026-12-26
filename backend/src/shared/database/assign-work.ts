/**
 * Giving one piece of a branch's work (a request, a lead, a test drive) to one of its people. An agent
 * sees nothing else. An assignment to somebody who has left the branch counts as none.
 */
import type { PoolClient } from "pg";
import { z } from "zod";
import type { BranchAccess } from "../domain/dealers.js";
import { ProblemError } from "../errors/problem.js";
import { addToOutbox } from "../outbox/outbox.js";

export const WORK_KINDS = ["quote_request", "lead", "test_drive"] as const;
export type WorkKind = (typeof WORK_KINDS)[number];

/** Tells the person. Ids only. */
export const WORK_ASSIGNED = "dealer.work_assigned";
export type WorkAssigned = { kind: WorkKind; id: string; branchId: string; membershipId: string };
export const workAssignedEvent = z.object({
  kind: z.enum(WORK_KINDS),
  id: z.uuid(),
  branchId: z.uuid(),
  membershipId: z.uuid(),
});

const SQL_COLLEAGUE = `
  SELECT 1 FROM dealer_memberships
   WHERE id = $1 AND dealer_id = $2 AND deleted_at IS NULL AND (branch_id = $3 OR role = 'owner')
     FOR SHARE`;

/** `sql` sets `assigned_to = $2` on the row `$1`. Null takes it away from whoever has it. */
export async function assignWork(
  client: PoolClient,
  { branchId, dealerId }: BranchAccess,
  sql: string,
  { kind, id, membershipId }: { kind: WorkKind; id: string; membershipId: string | null },
): Promise<void> {
  if (membershipId !== null) {
    const values = [membershipId, dealerId, branchId];
    if ((await client.query(SQL_COLLEAGUE, values)).rowCount === 0) {
      throw new ProblemError(422, "not_a_colleague", "That person doesn't work at this branch.");
    }
  }
  await client.query(sql, [id, membershipId]);
  if (membershipId !== null) {
    const payload = { kind, id, branchId, membershipId } satisfies WorkAssigned;
    await addToOutbox(client, { kind: WORK_ASSIGNED, payload });
  }
}
