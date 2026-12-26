/**
 * Who may act for a dealer's branch. A session says who someone is; where they work is in the database
 * and is read again on every request, so taking someone off a branch, or suspending the dealer, works
 * at once and not when a token runs out.
 *
 * A branch id in a URL is only a wish. For anyone who doesn't work there it doesn't exist (404).
 */
import type { Pool, PoolClient } from "pg";
import type { BranchAccess, DealerRole } from "../domain/dealers.js";
import { httpErrors } from "../errors/http-errors.js";
import { AccountClosedError, lockOpenAccounts } from "./open-account.js";

// The enum is in order of what they may do: whoever has two memberships gets the greater one.
const SQL_ACCESS = `
  SELECT m.id AS "membershipId", m.role, b.id AS "branchId", b.dealer_id AS "dealerId",
         b.showroom_id AS "showroomId", s.name AS "showroomName"
    FROM dealer_branches b
    JOIN dealers d ON d.id = b.dealer_id AND d.status = 'approved' AND d.deleted_at IS NULL
    JOIN dealer_memberships m ON m.dealer_id = d.id AND (m.branch_id = b.id OR m.role = 'owner')
     AND m.deleted_at IS NULL
    JOIN showrooms s ON s.id = b.showroom_id
   WHERE m.user_id = $1 AND b.id = $2 AND b.status = 'approved'
   ORDER BY m.role LIMIT 1`;
// THE DEALER FIRST, here and wherever a dealer is locked with anything of theirs. Postgres locks in the
// order written after OF. A dealer who closes their account locks the dealer and then goes through the
// rest, so whoever holds a branch or a time while waiting for the dealer would deadlock with them.
const SQL_HOLD_ACCESS = `${SQL_ACCESS} FOR SHARE OF d, b, m`;

const RANK: Readonly<Record<DealerRole, number>> = { owner: 0, manager: 1, agent: 2 };

/** For reading. Throws 404 if they don't work there, 403 if they may not do this there. */
export async function branchAccess(
  db: Pool | PoolClient,
  userId: string,
  branchId: string,
  atLeast: DealerRole = "agent",
): Promise<BranchAccess> {
  return allowed((await db.query<BranchAccess>(SQL_ACCESS, [userId, branchId])).rows[0], atLeast);
}

/**
 * For writing: as above, and it stays true until the transaction ends. Taking the person off the
 * branch, suspending the dealer and closing the account wait for it, or are seen by it.
 */
export async function holdBranchAccess(
  client: PoolClient,
  userId: string,
  branchId: string,
  atLeast: DealerRole = "agent",
): Promise<BranchAccess> {
  if ((await lockOpenAccounts(client, [userId])).length === 0) throw new AccountClosedError();
  const { rows } = await client.query<BranchAccess>(SQL_HOLD_ACCESS, [userId, branchId]);
  return allowed(rows[0], atLeast);
}

function allowed(access: BranchAccess | undefined, atLeast: DealerRole): BranchAccess {
  if (!access) throw notYourBranch();
  if (RANK[access.role] > RANK[atLeast]) {
    throw httpErrors.forbidden(
      `Only ${atLeast === "owner" ? "the owner" : "a manager"} can do this.`,
    );
  }
  return access;
}

/** Also for something of a branch that doesn't exist: the answer doesn't say which. */
export const notYourBranch = () =>
  httpErrors.notFound("branch_not_found", "You don't work at that branch.");

/** An agent sees only what is assigned to them: their membership to compare with, or null = all. */
export const onlyAssignedTo = ({ role, membershipId }: BranchAccess): string | null =>
  role === "agent" ? membershipId : null;
