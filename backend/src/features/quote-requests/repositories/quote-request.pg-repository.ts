/**
 * REPOSITORY (Postgres): private quote requests.
 *
 * Two kinds of reader, two kinds of SQL. The buyer's is `WHERE user_id = $1`. A showroom's starts at
 * its own thread (request_branches.id), after the reader's membership is checked, and never joins
 * another thread or selects user_id. An agent's is narrowed to what is assigned to them.
 *
 * Locks are always taken in the order account → request → branch or thread, so choosing, answering,
 * cancelling and suspending wait for each other instead of deadlocking.
 */
import type { Pool, PoolClient } from "pg";
import { assignWork } from "../../../shared/database/assign-work.js";
import {
  branchAccess,
  holdBranchAccess,
  notYourBranch,
  onlyAssignedTo,
} from "../../../shared/database/branch-access.js";
import { distanceKm, sameState } from "../../../shared/database/distance.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import type { ContactChannel } from "../../../shared/domain/contact.js";
import { NEARBY_RADIUS_KM } from "../../../shared/domain/nearby.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import type { Candidate } from "../engine/request-rules.js";
import {
  MAX_OPEN_REQUESTS,
  QUOTE_ANSWERED,
  QUOTE_REQUESTED,
  type AnswerNews,
  type DealerRequest,
  type DealerRequestDetail,
  type EligibleBranch,
  type InvitedBranch,
  type NewRequest,
  type QuotationVersion,
  type QuoteAnswered,
  type QuoteRequested,
  type RequestDetail,
  type RequestFacts,
  type RequestSummary,
  type Selection,
} from "../models/quote-request.model.js";
import type { Created, NewQuotation, QuoteRequestRepository } from "./quote-request.repository.js";

/** PORT: makes the enquiry on our transaction (met by the enquiries feature; container.ts). */
export type EnquiryWriter = (
  client: PoolClient,
  enquiry: {
    userId: string;
    idempotencyKey: string;
    showroomId: string;
    variantId: string;
    buyerName: string;
    phone: string;
    preferredContact: ContactChannel;
    message: string | null;
    assignedTo: string | null;
  },
) => Promise<string>;

const VARIANT_NAME = `
  (SELECT concat_ws(' ', b.name, m.name, x.name)
     FROM variants x JOIN models m ON m.id = x.model_id JOIN brands b ON b.id = m.brand_id
    WHERE x.id = q.variant_id) AS "variantName"`;
const FACTS = `q.deadline, q.cancelled_at AS "cancelledAt", q.selected_id AS "selectedId"`;
const PURCHASE = `q.variant_id AS "variantId", q.pincode, q.owner_type AS "ownerType",
  q.payment_mode AS "paymentMode", q.has_exchange AS "hasExchange"`;

// A showroom that can be asked: an approved branch of an approved dealer, open, near, that sells it.
const AVAILABLE = `(b.status = 'approved' AND s.is_active
  AND EXISTS (SELECT 1 FROM dealers d
               WHERE d.id = b.dealer_id AND d.status = 'approved' AND d.deleted_at IS NULL))`;
const ELIGIBLE = `
    FROM variants v
    JOIN models m ON m.id = v.model_id
    JOIN showrooms s ON s.brand_id = m.brand_id
    JOIN dealer_branches b ON b.showroom_id = s.id
    JOIN pincodes p ON p.pincode = $2
   WHERE v.id = $1 AND v.is_active AND ${AVAILABLE} AND ${sameState("s", "p")}
     AND ${distanceKm("s", "p")} <= $3`;
const SQL_ELIGIBLE = `
  SELECT b.id AS "branchId", s.id AS "showroomId", s.name AS "showroomName", s.area,
         ${distanceKm("s", "p")} AS "distanceKm",
         (SELECT jsonb_build_object('available', i.available, 'waitingDays', i.waiting_days,
                                    'confirmedAt', i.confirmed_at)
            FROM inventory i WHERE i.branch_id = b.id AND i.variant_id = v.id) AS stock
  ${ELIGIBLE} ORDER BY "distanceKm", s.id LIMIT 50`;
const SQL_COUNT_ELIGIBLE = `
  SELECT count(*)::int AS n ${ELIGIBLE} AND b.id = ANY($4::uuid[])`;

// One at a time per buyer, so that two new requests together can't pass the limit.
const SQL_ONE_AT_A_TIME = `
  SELECT pg_advisory_xact_lock(hashtextextended('quote_requests:' || $1::text, 0))`;
const SQL_BY_KEY = `
  SELECT id, input_hash FROM quote_requests WHERE user_id = $1 AND idempotency_key = $2`;
const SQL_COUNT_OPEN = `
  SELECT count(*)::int AS n FROM quote_requests
   WHERE user_id = $1 AND deleted_at IS NULL AND cancelled_at IS NULL AND selected_id IS NULL
     AND deadline > now()`;
const SQL_CREATE = `
  INSERT INTO quote_requests (user_id, idempotency_key, input_hash, variant_id, pincode, owner_type,
                              payment_mode, has_exchange, deadline)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`;
const SQL_ASK = `
  INSERT INTO request_branches (request_id, branch_id) SELECT $1, unnest($2::uuid[])`;

const SUMMARY = `
  SELECT q.id, ${PURCHASE}, ${VARIANT_NAME}, ${FACTS}, q.created_at AS "createdAt",
         (SELECT count(*)::int FROM request_branches t WHERE t.request_id = q.id) AS asked,
         (SELECT count(*)::int FROM request_branches t
            JOIN dealer_responses r ON r.request_branch_id = t.id
           WHERE t.request_id = q.id) AS answered,
         q.selected_version AS "selectedVersion", q.consented_at AS "consentedAt",
         q.enquiry_id AS "enquiryId"
    FROM quote_requests q WHERE q.user_id = $1 AND q.deleted_at IS NULL`;
const SQL_MINE = `${SUMMARY}
     AND ($2::uuid IS NULL OR (q.created_at, q.id) <
          (SELECT a.created_at, a.id FROM quote_requests a WHERE a.id = $2 AND a.user_id = $1))
   ORDER BY q.created_at DESC, q.id DESC LIMIT $3`;
const SQL_ONE = `${SUMMARY} AND q.id = $2`;

const VERSION = `
  'version', v.version, 'charges', v.charges, 'benefits', v.benefits, 'waitingDays', v.waiting_days,
  'validUntil', v.valid_until, 'payablePaise', v.payable_paise, 'createdAt', v.created_at`;
const SQL_THREADS = `
  SELECT t.id, s.id AS "showroomId", s.name AS "showroomName", s.area, ${AVAILABLE} AS available,
         (SELECT coalesce(jsonb_agg(jsonb_build_object(${VERSION}, 'audit', v.audit)
                                    ORDER BY v.version DESC), '[]')
            FROM response_versions v WHERE v.request_branch_id = t.id) AS versions
    FROM request_branches t
    JOIN dealer_branches b ON b.id = t.branch_id
    JOIN showrooms s ON s.id = b.showroom_id
   WHERE t.request_id = $1 ORDER BY s.name, t.id`;

const SQL_LOCK_MINE = `
  SELECT ${FACTS}, q.selected_version AS "selectedVersion", q.enquiry_id AS "enquiryId",
         q.variant_id AS "variantId"
    FROM quote_requests q WHERE q.user_id = $1 AND q.id = $2 AND q.deleted_at IS NULL FOR UPDATE`;
const SQL_CANCEL = `
  UPDATE quote_requests SET cancelled_at = coalesce(cancelled_at, now()) WHERE id = $1`;

// The branch and its dealer are held, so that a suspension comes before the choice or after it.
const SQL_CANDIDATE = `
  SELECT b.showroom_id AS "showroomId",
         (SELECT a.id FROM dealer_memberships a WHERE a.id = t.assigned_to AND a.deleted_at IS NULL)
           AS "assignedTo",
         b.status = 'approved' AND s.is_active AND d.status = 'approved' AND d.deleted_at IS NULL
           AS available
    FROM request_branches t
    JOIN dealer_branches b ON b.id = t.branch_id
    JOIN dealers d ON d.id = b.dealer_id
    JOIN showrooms s ON s.id = b.showroom_id
   WHERE t.id = $1 AND t.request_id = $2 FOR SHARE OF d, b, s`;
const SQL_CURRENT = `
  SELECT v.version AS "currentVersion", v.valid_until::text AS "validUntil", v.input_hash AS "inputHash"
    FROM dealer_responses r
    JOIN response_versions v ON v.request_branch_id = r.request_branch_id
     AND v.version = r.current_version
   WHERE r.request_branch_id = $1`;
const SQL_SELECT = `
  UPDATE quote_requests SET selected_id = $2, selected_version = $3, consented_at = now(),
                            enquiry_id = $4
   WHERE id = $1`;

// Nothing here comes from another thread, and nothing names the buyer.
const DEALER = `
  SELECT t.id, ${PURCHASE}, ${VARIANT_NAME}, ${FACTS}, t.created_at AS "receivedAt",
         (SELECT jsonb_build_object('membershipId', a.id,
                                    'name', coalesce(a.display_name, d.contact_name))
            FROM dealer_memberships a JOIN dealers d ON d.id = a.dealer_id
           WHERE a.id = t.assigned_to AND a.deleted_at IS NULL) AS "assignedTo",
         (SELECT jsonb_build_object('version', v.version, 'payablePaise', v.payable_paise,
                                    'validUntil', v.valid_until)
            FROM dealer_responses r JOIN response_versions v
              ON v.request_branch_id = r.request_branch_id AND v.version = r.current_version
           WHERE r.request_branch_id = t.id) AS current
    FROM request_branches t
    JOIN quote_requests q ON q.id = t.request_id AND q.deleted_at IS NULL`;
const SQL_FOR_BRANCH = `${DEALER}
   WHERE t.branch_id = $1 AND ($2::uuid IS NULL OR t.assigned_to = $2)
     AND ($3::uuid IS NULL OR (t.created_at, t.id) <
          (SELECT a.created_at, a.id FROM request_branches a WHERE a.id = $3 AND a.branch_id = $1))
   ORDER BY t.created_at DESC, t.id DESC LIMIT $4`;
const SQL_FOR_DEALER = `${DEALER} WHERE t.id = $1 AND ($2::uuid IS NULL OR t.assigned_to = $2)`;
const SQL_VERSIONS = `
  SELECT jsonb_build_object(${VERSION}) AS version FROM response_versions v
   WHERE v.request_branch_id = $1 ORDER BY v.version DESC`;
const SQL_BRANCH_OF = `SELECT branch_id FROM request_branches WHERE id = $1`;

const SQL_LOCK_THREAD = `
  SELECT ${FACTS} FROM request_branches t
    JOIN quote_requests q ON q.id = t.request_id AND q.deleted_at IS NULL
   WHERE t.id = $1 AND ($2::uuid IS NULL OR t.assigned_to = $2)
     FOR UPDATE OF t FOR SHARE OF q`;
const SQL_RESPOND = `
  INSERT INTO dealer_responses (request_branch_id, current_version) VALUES ($1, $2)
  ON CONFLICT (request_branch_id) DO UPDATE SET current_version = $2, updated_at = now()`;
const SQL_ADD_VERSION = `
  INSERT INTO response_versions (request_branch_id, version, input_hash, charges, benefits,
                                 waiting_days, valid_until, payable_paise, audit, quoted_by)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`;
const SQL_ASSIGN = `UPDATE request_branches SET assigned_to = $2 WHERE id = $1`;

const SQL_INVITED = `
  SELECT t.branch_id AS "branchId", t.id AS "responseId", ${VARIANT_NAME}
    FROM request_branches t JOIN quote_requests q ON q.id = t.request_id
   WHERE q.id = $1 AND q.deleted_at IS NULL AND q.cancelled_at IS NULL`;
const SQL_ANSWER_NEWS = `
  SELECT q.user_id AS "userId", q.id AS "requestId", s.name AS "showroomName", ${VARIANT_NAME}
    FROM request_branches t
    JOIN quote_requests q ON q.id = t.request_id AND q.deleted_at IS NULL
     AND q.selected_id IS NULL AND q.cancelled_at IS NULL
    JOIN dealer_branches b ON b.id = t.branch_id JOIN showrooms s ON s.id = b.showroom_id
   WHERE t.id = $1`;

type EligibleRow = Omit<EligibleBranch, "stock"> & {
  stock: { available: number; waitingDays: number | null; confirmedAt: string } | null;
};
type CurrentRow = { currentVersion: number; validUntil: string; inputHash: string };

export class PostgresQuoteRequestRepository implements QuoteRequestRepository {
  constructor(
    private readonly pool: Pool,
    private readonly writeEnquiry: EnquiryWriter,
  ) {}

  async findBranches(variantId: string, pincode: string): Promise<EligibleBranch[]> {
    const values = [variantId, pincode, NEARBY_RADIUS_KM];
    const { rows } = await this.pool.query<EligibleRow>(SQL_ELIGIBLE, values);
    return rows.map(({ stock, ...branch }) => ({
      ...branch,
      stock: stock && { ...stock, confirmedAt: new Date(stock.confirmedAt) },
    }));
  }

  create(
    userId: string,
    key: string,
    inputHash: string,
    request: NewRequest,
    check: () => void,
  ): Promise<Created> {
    return withOpenAccount(this.pool, userId, async (client): Promise<Created> => {
      await client.query(SQL_ONE_AT_A_TIME, [userId]);
      const earlier = await client.query<{ id: string; input_hash: string }>(SQL_BY_KEY, [
        userId,
        key,
      ]);
      if (earlier.rows[0]) {
        const { id, input_hash } = earlier.rows[0];
        return { outcome: "repeated", id, inputHash: input_hash };
      }
      check();
      const open = await client.query<{ n: number }>(SQL_COUNT_OPEN, [userId]);
      if ((open.rows[0]?.n ?? 0) >= MAX_OPEN_REQUESTS) return { outcome: "too_many" };
      const { variantId, pincode, branchIds } = request;
      const eligible = await client.query<{ n: number }>(SQL_COUNT_ELIGIBLE, [
        ...[variantId, pincode, NEARBY_RADIUS_KM, branchIds],
      ]);
      if (eligible.rows[0]?.n !== branchIds.length) return { outcome: "not_eligible" };

      const made = await client.query<{ id: string }>(SQL_CREATE, [
        ...[userId, key, inputHash, variantId, pincode, request.ownerType],
        ...[request.paymentMode, request.hasExchange, request.deadline],
      ]);
      const id = made.rows[0]?.id;
      if (!id) throw new Error("INSERT … RETURNING returned no row");
      await client.query(SQL_ASK, [id, branchIds]);
      const payload = { requestId: id } satisfies QuoteRequested;
      await addToOutbox(client, { kind: QUOTE_REQUESTED, payload });
      return { outcome: "created", id, inputHash };
    });
  }

  async listMine(userId: string, after: string | null, limit: number): Promise<RequestSummary[]> {
    return (await this.pool.query<RequestSummary>(SQL_MINE, [userId, after, limit])).rows;
  }

  async findMine(userId: string, requestId: string): Promise<RequestDetail | null> {
    const { rows } = await this.pool.query<Omit<RequestDetail, "branches">>(SQL_ONE, [
      userId,
      requestId,
    ]);
    if (!rows[0]) return null;
    const threads = await this.pool.query<RequestDetail["branches"][number]>(SQL_THREADS, [
      requestId,
    ]);
    return { ...rows[0], branches: threads.rows };
  }

  cancel(
    userId: string,
    requestId: string,
    check: (request: RequestFacts) => void,
  ): Promise<boolean> {
    return withOpenAccount(this.pool, userId, async (client) => {
      const { rows } = await client.query<RequestFacts>(SQL_LOCK_MINE, [userId, requestId]);
      if (!rows[0]) return false;
      check(rows[0]);
      await client.query(SQL_CANCEL, [requestId]);
      return true;
    });
  }

  select(
    userId: string,
    requestId: string,
    selection: Selection,
    check: (request: RequestFacts, candidate: Candidate) => void,
  ) {
    return withOpenAccount(this.pool, userId, async (client) => {
      const { rows } = await client.query<
        RequestFacts & {
          selectedVersion: number | null;
          enquiryId: string | null;
          variantId: string;
        }
      >(SQL_LOCK_MINE, [userId, requestId]);
      const request = rows[0];
      if (!request) return "not_found" as const;
      const { responseId, version, ...contact } = selection;
      if (request.enquiryId !== null) {
        const same = request.selectedId === responseId && request.selectedVersion === version;
        return same ? { enquiryId: request.enquiryId, created: false } : ("chosen_before" as const);
      }

      const found = await client.query<{
        showroomId: string;
        assignedTo: string | null;
        available: boolean;
      }>(SQL_CANDIDATE, [responseId, requestId]);
      const branch = found.rows[0];
      if (!branch) return "not_found" as const;
      const { showroomId, assignedTo, available } = branch;
      const current = (await client.query<CurrentRow>(SQL_CURRENT, [responseId])).rows[0];
      check(request, {
        available,
        currentVersion: current?.currentVersion ?? null,
        validUntil: current?.validUntil ?? null,
      });

      const enquiryId = await this.writeEnquiry(client, {
        ...contact,
        userId,
        showroomId,
        assignedTo,
        variantId: request.variantId,
        // The colon keeps it apart from every key that a buyer can send (0023).
        idempotencyKey: `quote-request:${requestId}`,
      });
      await client.query(SQL_SELECT, [requestId, responseId, version, enquiryId]);
      return { enquiryId, created: true };
    });
  }

  async listForBranch(
    userId: string,
    branchId: string,
    after: string | null,
    limit: number,
  ): Promise<DealerRequest[]> {
    const access = await branchAccess(this.pool, userId, branchId);
    const values = [branchId, onlyAssignedTo(access), after, limit];
    return (await this.pool.query<DealerRequest>(SQL_FOR_BRANCH, values)).rows;
  }

  async findForDealer(userId: string, responseId: string): Promise<DealerRequestDetail | null> {
    const branchId = await branchOf(this.pool, responseId);
    const access = await branchAccess(this.pool, userId, branchId);
    const { rows } = await this.pool.query<DealerRequest>(SQL_FOR_DEALER, [
      responseId,
      onlyAssignedTo(access),
    ]);
    if (!rows[0]) return null;
    const versions = await this.pool.query<{ version: QuotationVersion }>(SQL_VERSIONS, [
      responseId,
    ]);
    return { ...rows[0], branchId, versions: versions.rows.map((row) => row.version) };
  }

  addVersion(
    userId: string,
    responseId: string,
    expectedVersion: number,
    quotation: NewQuotation,
    check: (request: RequestFacts) => void,
  ) {
    return withTransaction(this.pool, async (client) => {
      const branchId = await branchOf(client, responseId);
      const access = await holdBranchAccess(client, userId, branchId);
      const { rows } = await client.query<RequestFacts>(SQL_LOCK_THREAD, [
        responseId,
        onlyAssignedTo(access),
      ]);
      if (!rows[0]) return "not_found" as const;
      const current = (await client.query<CurrentRow>(SQL_CURRENT, [responseId])).rows[0];
      const version = current?.currentVersion ?? 0;
      if (version === expectedVersion + 1 && current?.inputHash === quotation.inputHash) {
        return { version, created: false };
      }
      check(rows[0]);
      if (version !== expectedVersion) return "stale" as const;
      await insertVersion(client, responseId, version + 1, quotation, userId);
      const payload = { responseId, version: version + 1 } satisfies QuoteAnswered;
      await addToOutbox(client, { kind: QUOTE_ANSWERED, payload });
      return { version: version + 1, created: true };
    });
  }

  assign(userId: string, responseId: string, membershipId: string | null): Promise<void> {
    return withTransaction(this.pool, async (client) => {
      const branchId = await branchOf(client, responseId);
      const access = await holdBranchAccess(client, userId, branchId, "manager");
      const work = { kind: "quote_request", id: responseId, membershipId } as const;
      await assignWork(client, access, SQL_ASSIGN, work);
    });
  }

  async invited({ requestId }: QuoteRequested): Promise<InvitedBranch[]> {
    return (await this.pool.query<InvitedBranch>(SQL_INVITED, [requestId])).rows;
  }

  /** Null once they chose or gave up: another price is no news then. */
  async answerNews({ responseId }: QuoteAnswered): Promise<AnswerNews | null> {
    return (await this.pool.query<AnswerNews>(SQL_ANSWER_NEWS, [responseId])).rows[0] ?? null;
  }
}

async function branchOf(db: Pool | PoolClient, responseId: string): Promise<string> {
  const { rows } = await db.query<{ branch_id: string }>(SQL_BRANCH_OF, [responseId]);
  if (!rows[0]) throw notYourBranch();
  return rows[0].branch_id;
}

async function insertVersion(
  client: PoolClient,
  responseId: string,
  version: number,
  quotation: NewQuotation,
  userId: string,
): Promise<void> {
  await client.query(SQL_RESPOND, [responseId, version]);
  const charges = quotation.charges.map(({ code, amount }) => ({ code, amountPaise: amount }));
  const benefits = quotation.benefits.map(({ value, ...rest }) => ({ ...rest, valuePaise: value }));
  await client.query(SQL_ADD_VERSION, [
    ...[responseId, version, quotation.inputHash],
    ...[JSON.stringify(charges), JSON.stringify(benefits)],
    ...[quotation.waitingDays, quotation.validUntil, quotation.payablePaise],
    ...[quotation.audit && JSON.stringify(quotation.audit), userId],
  ]);
}
