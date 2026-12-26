/**
 * REPOSITORY (Postgres): enquiries, for the people of the branch they were sent to. Which one that is
 * was fixed when the buyer agreed (enquiries.branch_id): another dealer who takes over the showroom
 * never sees them. Whether the reader works there is checked first, every time.
 */
import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { assignWork } from "../../../shared/database/assign-work.js";
import {
  branchAccess,
  holdBranchAccess,
  notYourBranch,
  onlyAssignedTo,
} from "../../../shared/database/branch-access.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import type { EnquiryStatus, NewEnquiry } from "../models/enquiry.model.js";
import {
  SALE_REPORTED,
  type Lead,
  type LeadNews,
  type LeadStep,
  type SaleReported,
} from "../models/lead.model.js";
import { insertEnquiryOnce, moveEnquiryOn } from "./enquiry.pg-repository.js";
import type { LeadContact, LeadRepository } from "./lead.repository.js";

const VARIANT_NAME = `
  (SELECT concat_ws(' ', c.name, m.name, x.name)
     FROM variants x JOIN models m ON m.id = x.model_id JOIN brands c ON c.id = m.brand_id
    WHERE x.id = e.variant_id) AS "variantName"`;
// Without consent on record it isn't theirs to see.
const LEADS = `
  SELECT e.id, b.id AS "branchId", e.variant_id AS "variantId", ${VARIANT_NAME},
         e.buyer_name AS "buyerName", e.preferred_contact AS "preferredContact", e.message, e.status,
         e.created_at AS "createdAt", e.contacted_at AS "contactedAt",
         e.sale_reported_at AS "saleReportedAt", e.purchase_answer AS "purchaseAnswer",
         (SELECT jsonb_build_object('membershipId', a.id,
                                    'name', coalesce(a.display_name, d.contact_name))
            FROM dealer_memberships a JOIN dealers d ON d.id = a.dealer_id
           WHERE a.id = e.assigned_to AND a.deleted_at IS NULL) AS "assignedTo",
         (SELECT q.selected_id FROM quote_requests q
            JOIN request_branches t ON t.id = q.selected_id AND t.branch_id = b.id
           WHERE q.enquiry_id = e.id AND q.deleted_at IS NULL) AS "quoteRequestId"
    FROM enquiries e
    JOIN dealer_branches b ON b.id = e.branch_id AND b.status = 'approved'
   WHERE e.deleted_at IS NULL AND e.consented_at IS NOT NULL`;
const SQL_LIST = `${LEADS} AND b.id = $1 AND ($2::uuid IS NULL OR e.assigned_to = $2)
     AND ($3::uuid IS NULL
          OR (e.created_at, e.id) < (SELECT a.created_at, a.id FROM enquiries a WHERE a.id = $3))
   ORDER BY e.created_at DESC, e.id DESC LIMIT $4`;
const SQL_FIND = `${LEADS} AND e.id = $1 AND ($2::uuid IS NULL OR e.assigned_to = $2)`;

const SQL_BRANCH_OF = `
  SELECT b.id FROM enquiries e
    JOIN dealer_branches b ON b.id = e.branch_id AND b.status = 'approved'
   WHERE e.id = $1 AND e.deleted_at IS NULL AND e.consented_at IS NOT NULL`;
const SQL_LOCK = `
  SELECT phone, status, sale_reported_at AS "saleReportedAt" FROM enquiries
   WHERE id = $1 AND deleted_at IS NULL AND ($2::uuid IS NULL OR assigned_to = $2) FOR UPDATE`;
const SQL_PROGRESS = `
  UPDATE enquiries SET contacted_at = coalesce(contacted_at, now()),
         sale_reported_at = CASE WHEN $2 THEN coalesce(sale_reported_at, now())
                                 ELSE sale_reported_at END
   WHERE id = $1`;
const SQL_ASSIGN = `UPDATE enquiries SET assigned_to = $2 WHERE id = $1`;

const SQL_NEWS = `
  SELECT b.id AS "branchId", e.assigned_to AS "assignedTo", e.user_id AS "userId",
         s.name AS "showroomName", ${VARIANT_NAME}
    FROM enquiries e
    JOIN showrooms s ON s.id = e.showroom_id
    JOIN dealer_branches b ON b.id = e.branch_id AND b.status = 'approved'
   WHERE e.id = $1 AND e.deleted_at IS NULL`;

type LockedRow = { phone: string; status: EnquiryStatus; saleReportedAt: Date | null };

export class PostgresLeadRepository implements LeadRepository {
  constructor(private readonly pool: Pool) {}

  async list(
    userId: string,
    branchId: string,
    after: string | null,
    limit: number,
  ): Promise<Lead[]> {
    const access = await branchAccess(this.pool, userId, branchId);
    const values = [branchId, onlyAssignedTo(access), after, limit];
    return (await this.pool.query<Lead>(SQL_LIST, values)).rows;
  }

  export(userId: string, branchId: string, limit: number): Promise<Lead[]> {
    return withTransaction(this.pool, async (client) => {
      const { dealerId } = await holdBranchAccess(client, userId, branchId, "manager");
      const { rows } = await client.query<Lead>(SQL_LIST, [branchId, null, null, limit]);
      await recordActivity(client, {
        by: userId,
        action: "dealer.leads_exported",
        entity: "dealer",
        entityId: dealerId,
        details: { branchId, count: rows.length },
      });
      return rows;
    });
  }

  async find(userId: string, enquiryId: string): Promise<Lead | null> {
    const access = await branchAccess(this.pool, userId, await branchOf(this.pool, enquiryId));
    const { rows } = await this.pool.query<Lead>(SQL_FIND, [enquiryId, onlyAssignedTo(access)]);
    return rows[0] ?? null;
  }

  viewContact(userId: string, enquiryId: string): Promise<LeadContact | "not_found" | "closed"> {
    return withTransaction(this.pool, async (client) => {
      const branchId = await branchOf(client, enquiryId);
      const lead = await this.lock(client, userId, enquiryId, branchId);
      if (!lead) return "not_found";
      if (lead.status === "closed") return "closed";
      await recordActivity(client, {
        by: userId,
        action: "enquiry.contact_viewed",
        entity: "enquiry",
        entityId: enquiryId,
        details: { via: "portal", branchId },
      });
      if (lead.status === "new") {
        const move = { to: "sent", closeReason: null, by: userId, via: "portal" } as const;
        await moveEnquiryOn(client, enquiryId, { ...move, from: ["new"] });
      }
      return { phone: lead.phone };
    });
  }

  progress(userId: string, enquiryId: string, step: LeadStep): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      const branchId = await branchOf(client, enquiryId);
      const lead = await this.lock(client, userId, enquiryId, branchId);
      if (!lead) return false;
      await client.query(SQL_PROGRESS, [enquiryId, step === "sold"]);
      if (step === "sold" && lead.saleReportedAt === null) {
        const payload = { enquiryId } satisfies SaleReported;
        await addToOutbox(client, { kind: SALE_REPORTED, payload });
      }
      return true;
    });
  }

  assign(userId: string, enquiryId: string, membershipId: string | null): Promise<void> {
    return withTransaction(this.pool, async (client) => {
      const branchId = await branchOf(client, enquiryId);
      const access = await holdBranchAccess(client, userId, branchId, "manager");
      const work = { kind: "lead", id: enquiryId, membershipId } as const;
      await assignWork(client, access, SQL_ASSIGN, work);
    });
  }

  /** For the messages about it; null when the showroom isn't run by a dealer here. */
  async news(enquiryId: string): Promise<LeadNews | null> {
    return (await this.pool.query<LeadNews>(SQL_NEWS, [enquiryId])).rows[0] ?? null;
  }

  private async lock(client: PoolClient, userId: string, enquiryId: string, branchId: string) {
    const access = await holdBranchAccess(client, userId, branchId);
    const values = [enquiryId, onlyAssignedTo(access)];
    return (await client.query<LockedRow>(SQL_LOCK, values)).rows[0] ?? null;
  }
}

async function branchOf(db: Pool | PoolClient, enquiryId: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(SQL_BRANCH_OF, [enquiryId]);
  if (!rows[0]) throw notYourBranch();
  return rows[0].id;
}

/**
 * For the quote-requests feature (its EnquiryWriter port): the enquiry of a chosen price, on the
 * transaction that records the choice, and already with whoever handled the request.
 */
export async function writeEnquiry(
  client: PoolClient,
  { assignedTo, ...enquiry }: Omit<NewEnquiry, "offerId"> & { assignedTo: string | null },
): Promise<string> {
  const made = await insertEnquiryOnce(client, { ...enquiry, offerId: null });
  // The request has no enquiry yet, and nobody else can use this key: one that was there before is
  // about something else, and is never linked.
  if (!made.created) throw new Error("the enquiry of a chosen price was there before the choice");
  const { enquiry: stored } = made;
  if (assignedTo !== null) await client.query(SQL_ASSIGN, [stored.id, assignedTo]);
  return stored.id;
}
