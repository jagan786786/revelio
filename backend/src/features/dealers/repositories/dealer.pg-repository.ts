/**
 * REPOSITORY (Postgres): dealerships, their branches and people. What a dealer does is held to their
 * membership in the same transaction (holdBranchAccess); an administrator's decision is saved with its
 * line in the activity log and the message to the dealer.
 */
import type { Pool, PoolClient } from "pg";
import { announceShowroomLinked } from "../../../shared/domain/market-source.js";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { branchAccess, holdBranchAccess } from "../../../shared/database/branch-access.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import type { DealerRole } from "../../../shared/domain/dealers.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import {
  AlreadyAMemberError,
  DealerNotApprovedError,
  InvitationNotValidError,
  ShowroomTakenError,
} from "../errors/dealer.errors.js";
import {
  BRANCH_DECIDED,
  BRANCH_STATUS_BEFORE,
  DEALER_DECIDED,
  DEALER_STATUS_BEFORE,
  INVITATION_DAYS,
  type Application,
  type ApplicationInput,
  type Branch,
  type BranchDecision,
  type BranchDecided,
  type BranchReport,
  type BranchStatus,
  type DealerDecided,
  type DealerDecision,
  type Dealership,
  type DealerStatus,
  type DecisionNews,
  type Invitation,
  type LinkableShowroom,
  type Member,
  type Team,
  type Worker,
  type Workplace,
  type Workspace,
} from "../models/dealer.model.js";
import type {
  DealerRepository,
  Decision,
  DecisionResult,
  NewInvitation,
} from "./dealer.repository.js";

// Also refused by dealers_one_each_idx; DO NOTHING covers both that and the retried key.
const SQL_APPLY = `
  INSERT INTO dealers (user_id, idempotency_key, input_hash, business_name, gstin, contact_name,
                       contact_phone, evidence_ref)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING RETURNING id`;
const SQL_BY_KEY = `
  SELECT id, input_hash FROM dealers WHERE user_id = $1 AND idempotency_key = $2`;

const DEALERSHIP = `d.id, d.business_name AS "businessName", d.status, d.reason,
  d.created_at AS "createdAt"`;
// The latest: after a rejection there can be a new one.
const SQL_MINE = `
  SELECT ${DEALERSHIP} FROM dealers d WHERE d.user_id = $1 AND d.deleted_at IS NULL
   ORDER BY d.created_at DESC LIMIT 1`;
const BRANCH = `b.id, b.showroom_id AS "showroomId", s.name AS "showroomName", s.area,
  c.name AS brand, b.status, b.reason`;
const SQL_BRANCHES = `
  SELECT ${BRANCH} FROM dealer_branches b
    JOIN showrooms s ON s.id = b.showroom_id JOIN brands c ON c.id = s.brand_id
   WHERE b.dealer_id = $1 ORDER BY b.created_at, b.id`;
const SQL_WORKPLACES = `
  SELECT DISTINCT ON (s.name, b.id) b.id AS "branchId", b.showroom_id AS "showroomId",
         s.name AS "showroomName", s.area, c.name AS brand, m.role
    FROM dealer_memberships m
    JOIN dealers d ON d.id = m.dealer_id AND d.status = 'approved' AND d.deleted_at IS NULL
    JOIN dealer_branches b ON b.dealer_id = d.id AND b.status = 'approved'
     AND (m.branch_id = b.id OR m.role = 'owner')
    JOIN showrooms s ON s.id = b.showroom_id JOIN brands c ON c.id = s.brand_id
   WHERE m.user_id = $1 AND m.deleted_at IS NULL
   ORDER BY s.name, b.id, m.role`;

const SQL_OWNED = `
  SELECT id FROM dealers
   WHERE user_id = $1 AND status = 'approved' AND deleted_at IS NULL FOR SHARE`;
const SQL_SHOWROOMS = `
  SELECT s.id, s.name, s.area, c.name AS brand
    FROM showrooms s JOIN brands c ON c.id = s.brand_id
   WHERE s.is_active AND (s.name ILIKE $1 OR s.area ILIKE $1)
     AND NOT EXISTS (SELECT 1 FROM dealer_branches b
                       JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL
                      WHERE b.showroom_id = s.id AND b.status = 'approved')
   ORDER BY s.name, s.id LIMIT 20`;
const SQL_REQUEST_BRANCH = `
  INSERT INTO dealer_branches (dealer_id, showroom_id, evidence_ref, created_by)
  SELECT $1, s.id, $3, $4 FROM showrooms s
   WHERE s.id = $2 AND s.is_active
     AND NOT EXISTS (SELECT 1 FROM dealer_branches b
                       JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL
                      WHERE b.showroom_id = s.id AND b.status = 'approved')
  ON CONFLICT DO NOTHING RETURNING id`;
const SQL_SHOWROOM_OPEN = `SELECT 1 FROM showrooms WHERE id = $1 AND is_active`;

const SQL_MEMBERS = `
  SELECT m.id AS "membershipId", coalesce(m.display_name, d.contact_name) AS name, m.role,
         m.created_at AS since, m.user_id = $2 AS you
    FROM dealer_branches b
    JOIN dealers d ON d.id = b.dealer_id
    JOIN dealer_memberships m ON m.dealer_id = b.dealer_id AND (m.branch_id = b.id OR m.role = 'owner')
   WHERE b.id = $1 AND m.deleted_at IS NULL ORDER BY m.role, m.created_at`;
const SQL_INVITATIONS = `
  SELECT id, display_name AS name, role, expires_at AS "expiresAt" FROM dealer_invitations
   WHERE branch_id = $1 AND accepted_at IS NULL AND withdrawn_at IS NULL AND expires_at > now()
   ORDER BY created_at`;
const SQL_INVITE = `
  INSERT INTO dealer_invitations (branch_id, role, display_name, code_hash, created_by, expires_at)
  VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6))
  RETURNING id, expires_at AS "expiresAt"`;
const SQL_WITHDRAW = `
  UPDATE dealer_invitations SET withdrawn_at = now(), display_name = NULL
   WHERE id = $1 AND branch_id = $2 AND accepted_at IS NULL AND withdrawn_at IS NULL`;
// Locked, so that a code is used once.
const SQL_OPEN_INVITATION = `
  SELECT i.id, i.branch_id, i.role, i.display_name, b.dealer_id FROM dealer_invitations i
    JOIN dealer_branches b ON b.id = i.branch_id AND b.status = 'approved'
    JOIN dealers d ON d.id = b.dealer_id AND d.status = 'approved' AND d.deleted_at IS NULL
   WHERE i.code_hash = $1 AND i.accepted_at IS NULL AND i.withdrawn_at IS NULL
     AND i.expires_at > now()
     FOR SHARE OF d, b FOR UPDATE OF i`;
const SQL_WORKS_THERE = `
  SELECT 1 FROM dealer_memberships
   WHERE dealer_id = $1 AND user_id = $3 AND deleted_at IS NULL
     AND (branch_id = $2 OR role = 'owner')`;
const SQL_JOIN = `
  INSERT INTO dealer_memberships (dealer_id, branch_id, user_id, role, display_name)
  VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING id`;
const SQL_ACCEPTED = `
  UPDATE dealer_invitations SET accepted_at = now(), membership_id = $2, display_name = NULL
   WHERE id = $1`;
// Waits for what this person is saving at this moment (holdBranchAccess), then stops the rest. The
// owner isn't on the branch (branch_id null), so can't be taken off it.
const SQL_REMOVE = `
  UPDATE dealer_memberships SET deleted_at = now()
   WHERE id = $1 AND branch_id = $2 AND deleted_at IS NULL`;

const IN_PERIOD = (column: string) => `
  ${column} >= $2::date::timestamp AT TIME ZONE 'Asia/Kolkata'
  AND ${column} < ($3::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'`;
const SQL_REPORT = `
  SELECT
    (SELECT jsonb_build_object('received', count(*), 'answered', count(r.request_branch_id),
                               'chosen', count(*) FILTER (WHERE q.selected_id = t.id))
       FROM request_branches t JOIN quote_requests q ON q.id = t.request_id
       LEFT JOIN dealer_responses r ON r.request_branch_id = t.id
      WHERE t.branch_id = b.id AND ${IN_PERIOD("t.created_at")}) AS requests,
    (SELECT jsonb_build_object('received', count(*), 'contacted', count(e.contacted_at),
                               'saleReported', count(e.sale_reported_at),
                               'purchased', count(*) FILTER (WHERE e.purchase_answer))
       FROM enquiries e WHERE e.branch_id = b.id AND ${IN_PERIOD("e.created_at")}) AS leads,
    (SELECT jsonb_build_object('booked', count(*), 'done', count(*) FILTER (WHERE x.status = 'done'))
       FROM test_drives x JOIN test_drive_slots l ON l.id = x.slot_id
      WHERE l.branch_id = b.id AND ${IN_PERIOD("x.created_at")}) AS "testDrives"
    FROM dealer_branches b WHERE b.id = $1`;

const SQL_APPLICATIONS = `
  SELECT ${DEALERSHIP}, d.gstin, d.contact_name AS "contactName", d.contact_phone AS "contactPhone",
         d.evidence_ref AS "evidenceRef", d.version,
         (SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', b.id, 'showroomId', b.showroom_id, 'showroomName', s.name, 'area', s.area,
                   'brand', c.name, 'status', b.status, 'reason', b.reason,
                   'evidenceRef', b.evidence_ref, 'version', b.version) ORDER BY b.created_at, b.id),
                 '[]')
            FROM dealer_branches b JOIN showrooms s ON s.id = b.showroom_id
            JOIN brands c ON c.id = s.brand_id WHERE b.dealer_id = d.id) AS branches
    FROM dealers d
   WHERE d.deleted_at IS NULL AND ($1::dealer_status IS NULL OR d.status = $1)
     AND ($2::uuid IS NULL
          OR (d.created_at, d.id) < (SELECT a.created_at, a.id FROM dealers a WHERE a.id = $2))
   ORDER BY d.created_at DESC, d.id DESC LIMIT $3`;

const SQL_LOCK_DEALER = `
  SELECT user_id, status, version FROM dealers WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`;
const SQL_DECIDE_DEALER = `
  UPDATE dealers SET status = $2, reason = $3, version = version + 1, status_changed_at = now()
   WHERE id = $1`;
const SQL_MAKE_OWNER = `
  INSERT INTO dealer_memberships (dealer_id, user_id, role) VALUES ($1, $2, 'owner')
  ON CONFLICT DO NOTHING`;
const SQL_LOCK_BRANCH = `
  SELECT b.status, b.version, b.showroom_id, d.user_id, d.id AS dealer_id
    FROM dealer_branches b JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL
   WHERE b.id = $1 FOR UPDATE OF b`;
// A dealer who closed their account has no showroom any more.
const SQL_RELEASE_SHOWROOM = `
  UPDATE dealer_branches b
     SET status = 'rejected', reason = 'The dealership closed its account', version = b.version + 1
    FROM dealers d
   WHERE b.showroom_id = $1 AND b.status = 'approved' AND d.id = b.dealer_id
     AND d.deleted_at IS NOT NULL`;
const SQL_DECIDE_BRANCH = `
  UPDATE dealer_branches SET status = $2, reason = $3, version = version + 1 WHERE id = $1`;

const SQL_DEALER_NEWS = `
  SELECT user_id AS "ownerId", business_name AS name, reason FROM dealers
   WHERE id = $1 AND status = $2::dealer_status AND version = $3 AND deleted_at IS NULL`;
const SQL_BRANCH_NEWS = `
  SELECT d.user_id AS "ownerId", s.name, b.reason FROM dealer_branches b
    JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL
    JOIN showrooms s ON s.id = b.showroom_id
   WHERE b.id = $1 AND b.status = $2::branch_status AND b.version = $3`;

// Whom a branch's news is for: the owner, its managers, and the agent it is assigned to.
const SQL_STAFF = `
  SELECT DISTINCT m.user_id FROM dealer_branches b
    JOIN dealers d ON d.id = b.dealer_id AND d.status = 'approved' AND d.deleted_at IS NULL
    JOIN dealer_memberships m ON m.dealer_id = d.id AND m.deleted_at IS NULL
   WHERE b.id = $1 AND b.status = 'approved'
     AND (m.role = 'owner' OR (m.branch_id = b.id AND (m.role = 'manager' OR m.id = $2::uuid)))`;

const SQL_WORKER = `
  SELECT m.user_id AS "userId", b.id AS "branchId", s.name AS "showroomName"
    FROM dealer_memberships m
    JOIN dealers d ON d.id = m.dealer_id AND d.status = 'approved' AND d.deleted_at IS NULL
    JOIN dealer_branches b ON b.dealer_id = d.id AND b.status = 'approved'
     AND (b.id = m.branch_id OR m.role = 'owner')
    JOIN showrooms s ON s.id = b.showroom_id
   WHERE m.id = $1 AND b.id = $2 AND m.deleted_at IS NULL`;

const UNIQUE_VIOLATION = "23505";

export class PostgresDealerRepository implements DealerRepository {
  constructor(private readonly pool: Pool) {}

  apply(userId: string, key: string, inputHash: string, input: ApplicationInput) {
    return withOpenAccount(this.pool, userId, async (client) => {
      const made = await client.query<{ id: string }>(SQL_APPLY, [
        ...[userId, key, inputHash, input.businessName, input.gstin, input.contactName],
        ...[input.contactPhone, input.evidenceRef],
      ]);
      if (made.rows[0]) return { id: made.rows[0].id, inputHash, created: true };
      const { rows } = await client.query<{ id: string; input_hash: string }>(SQL_BY_KEY, [
        userId,
        key,
      ]);
      const earlier = rows[0];
      return earlier ? { id: earlier.id, inputHash: earlier.input_hash, created: false } : null;
    });
  }

  async workspace(userId: string): Promise<Workspace> {
    const [mine, workplaces] = await Promise.all([
      this.pool.query<Omit<Dealership, "createdAt"> & { createdAt: Date }>(SQL_MINE, [userId]),
      this.pool.query<Workplace>(SQL_WORKPLACES, [userId]),
    ]);
    const dealership = mine.rows[0];
    if (!dealership) return { dealership: null, workplaces: workplaces.rows };
    const branches = await this.pool.query<Branch>(SQL_BRANCHES, [dealership.id]);
    return {
      dealership: {
        ...dealership,
        createdAt: dealership.createdAt.toISOString(),
        branches: branches.rows,
      },
      workplaces: workplaces.rows,
    };
  }

  async findShowrooms(userId: string, search: string): Promise<LinkableShowroom[] | null> {
    const owned = await this.pool.query(SQL_OWNED, [userId]);
    if (owned.rowCount === 0) return null;
    const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    return (await this.pool.query<LinkableShowroom>(SQL_SHOWROOMS, [pattern])).rows;
  }

  requestBranch(userId: string, showroomId: string, evidenceRef: string): Promise<string | null> {
    return withOpenAccount(this.pool, userId, async (client) => {
      const owned = await client.query<{ id: string }>(SQL_OWNED, [userId]);
      const dealerId = owned.rows[0]?.id;
      if (!dealerId) throw new DealerNotApprovedError();
      const values = [dealerId, showroomId, evidenceRef, userId];
      const made = await client.query<{ id: string }>(SQL_REQUEST_BRANCH, values);
      if (made.rows[0]) return made.rows[0].id;
      const open = await client.query(SQL_SHOWROOM_OPEN, [showroomId]);
      if (open.rowCount === 0) return null;
      throw new ShowroomTakenError();
    });
  }

  async team(userId: string, branchId: string): Promise<Team> {
    await branchAccess(this.pool, userId, branchId, "manager");
    const [members, invitations] = await Promise.all([
      this.pool.query<Omit<Member, "since"> & { since: Date }>(SQL_MEMBERS, [branchId, userId]),
      this.pool.query<Omit<Invitation, "expiresAt"> & { expiresAt: Date }>(SQL_INVITATIONS, [
        branchId,
      ]),
    ]);
    return {
      members: members.rows.map((row) => ({ ...row, since: row.since.toISOString() })),
      invitations: invitations.rows.map((row) => ({
        ...row,
        expiresAt: row.expiresAt.toISOString(),
      })),
    };
  }

  invite(userId: string, { branchId, name, role, codeHash }: NewInvitation) {
    return withTransaction(this.pool, async (client) => {
      await holdBranchAccess(client, userId, branchId, "owner");
      const { rows } = await client.query<{ id: string; expiresAt: Date }>(SQL_INVITE, [
        ...[branchId, role, name, codeHash, userId, INVITATION_DAYS],
      ]);
      const made = rows[0];
      if (!made) throw new Error("INSERT … RETURNING returned no row");
      return { id: made.id, expiresAt: made.expiresAt.toISOString() };
    });
  }

  withdrawInvitation(userId: string, branchId: string, invitationId: string): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      await holdBranchAccess(client, userId, branchId, "owner");
      return (await client.query(SQL_WITHDRAW, [invitationId, branchId])).rowCount === 1;
    });
  }

  join(userId: string, codeHash: string): Promise<string> {
    return withOpenAccount(this.pool, userId, async (client) => {
      const { rows } = await client.query<{
        id: string;
        branch_id: string;
        dealer_id: string;
        role: DealerRole;
        display_name: string;
      }>(SQL_OPEN_INVITATION, [codeHash]);
      const invitation = rows[0];
      if (!invitation) throw new InvitationNotValidError();
      const { dealer_id, branch_id, role, display_name } = invitation;
      const there = await client.query(SQL_WORKS_THERE, [dealer_id, branch_id, userId]);
      if (there.rowCount !== 0) throw new AlreadyAMemberError();
      const joined = await client.query<{ id: string }>(SQL_JOIN, [
        ...[dealer_id, branch_id, userId, role, display_name],
      ]);
      const membershipId = joined.rows[0]?.id;
      if (!membershipId) throw new AlreadyAMemberError();
      await client.query(SQL_ACCEPTED, [invitation.id, membershipId]);
      await recordActivity(client, {
        by: userId,
        action: "dealer.member_joined",
        entity: "dealer",
        entityId: dealer_id,
        details: { branchId: branch_id, role },
      });
      return branch_id;
    });
  }

  removeMember(userId: string, branchId: string, membershipId: string): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      const { dealerId } = await holdBranchAccess(client, userId, branchId, "owner");
      const removed = await client.query(SQL_REMOVE, [membershipId, branchId]);
      if (removed.rowCount === 0) return false;
      await recordActivity(client, {
        by: userId,
        action: "dealer.member_removed",
        entity: "dealer",
        entityId: dealerId,
        details: { branchId, membershipId },
      });
      return true;
    });
  }

  async report(userId: string, branchId: string, from: string, to: string): Promise<BranchReport> {
    await branchAccess(this.pool, userId, branchId, "manager");
    const { rows } = await this.pool.query<BranchReport>(SQL_REPORT, [branchId, from, to]);
    if (!rows[0]) throw new Error("the branch this person works at is missing");
    return rows[0];
  }

  async listApplications(
    status: DealerStatus | null,
    after: string | null,
    limit: number,
  ): Promise<Application[]> {
    const { rows } = await this.pool.query<Omit<Application, "createdAt"> & { createdAt: Date }>(
      SQL_APPLICATIONS,
      [status, after, limit],
    );
    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }

  decideDealer(dealerId: string, input: Decision<DealerDecision>): Promise<DecisionResult> {
    return withTransaction(this.pool, async (client): Promise<DecisionResult> => {
      const { rows } = await client.query<{
        user_id: string;
        status: DealerStatus;
        version: number;
      }>(SQL_LOCK_DEALER, [dealerId]);
      const dealer = rows[0];
      if (!dealer) return { outcome: "not_found" };
      if (dealer.user_id === input.by) return { outcome: "own" };
      const allowed = DEALER_STATUS_BEFORE[input.decision].includes(dealer.status);
      if (!allowed || dealer.version !== input.version) {
        return { outcome: "conflict", current: dealer.status };
      }
      const reason = input.decision === "approved" ? null : input.reason;
      await client.query(SQL_DECIDE_DEALER, [dealerId, input.decision, reason]);
      if (input.decision === "approved") {
        await client.query(SQL_MAKE_OWNER, [dealerId, dealer.user_id]);
      }
      await recordDecision(client, dealerId, null, input);
      const payload = {
        ...{ dealerId, status: input.decision, version: dealer.version + 1 },
      } satisfies DealerDecided;
      await addToOutbox(client, { kind: DEALER_DECIDED, payload });
      return { outcome: "decided" };
    });
  }

  async decideBranch(branchId: string, input: Decision<BranchDecision>): Promise<DecisionResult> {
    try {
      return await withTransaction(this.pool, (client) =>
        this.decideBranchOn(client, branchId, input),
      );
    } catch (error) {
      // Another dealer's claim on the showroom was approved first.
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) return { outcome: "taken" };
      throw error;
    }
  }

  private async decideBranchOn(
    client: PoolClient,
    branchId: string,
    input: Decision<BranchDecision>,
  ): Promise<DecisionResult> {
    const { rows } = await client.query<{
      status: BranchStatus;
      version: number;
      showroom_id: string;
      user_id: string;
      dealer_id: string;
    }>(SQL_LOCK_BRANCH, [branchId]);
    const branch = rows[0];
    if (!branch) return { outcome: "not_found" };
    if (branch.user_id === input.by) return { outcome: "own" };
    const allowed = BRANCH_STATUS_BEFORE[input.decision].includes(branch.status);
    if (!allowed || branch.version !== input.version) {
      return { outcome: "conflict", current: branch.status };
    }
    if (input.decision === "approved") {
      await client.query(SQL_RELEASE_SHOWROOM, [branch.showroom_id]);
    }
    const reason = input.decision === "approved" ? null : input.reason;
    await client.query(SQL_DECIDE_BRANCH, [branchId, input.decision, reason]);
    await recordDecision(client, branch.dealer_id, branch.showroom_id, input);
    const payload = {
      ...{ branchId, status: input.decision, version: branch.version + 1 },
    } satisfies BranchDecided;
    await addToOutbox(client, { kind: BRANCH_DECIDED, payload });
    if (input.decision === "approved") await announceShowroomLinked(client, branch.showroom_id);
    return { outcome: "decided" };
  }

  /** Null once a later decision replaced it: that one tells them. */
  async dealerNews({ dealerId, status, version }: DealerDecided): Promise<DecisionNews | null> {
    const values = [dealerId, status, version];
    return (await this.pool.query<DecisionNews>(SQL_DEALER_NEWS, values)).rows[0] ?? null;
  }

  /** Null once they have left. */
  async findWorker(membershipId: string, branchId: string): Promise<Worker | null> {
    return (await this.pool.query<Worker>(SQL_WORKER, [membershipId, branchId])).rows[0] ?? null;
  }

  async staffToTell(branchId: string, assignedTo: string | null): Promise<string[]> {
    const { rows } = await this.pool.query<{ user_id: string }>(SQL_STAFF, [branchId, assignedTo]);
    return rows.map((row) => row.user_id);
  }

  async branchNews({ branchId, status, version }: BranchDecided): Promise<DecisionNews | null> {
    const values = [branchId, status, version];
    return (await this.pool.query<DecisionNews>(SQL_BRANCH_NEWS, values)).rows[0] ?? null;
  }
}

function recordDecision(
  client: PoolClient,
  dealerId: string,
  showroomId: string | null,
  { decision, reason, checked, by }: Decision<DealerDecision>,
): Promise<number> {
  return recordActivity(client, {
    by,
    action: showroomId ? `dealer.branch_${decision}` : `dealer.${decision}`,
    entity: "dealer",
    entityId: dealerId,
    details: {
      ...(showroomId && { showroomId }),
      ...(reason && { reason }),
      ...(checked && { checked }),
    },
  });
}
