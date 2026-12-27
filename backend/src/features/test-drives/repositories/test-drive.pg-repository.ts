/**
 * REPOSITORY (Postgres): slots and bookings.
 *
 * Two buyers for one time: the database decides, with a unique index on the slots that are taken
 * (test_drives_slot_idx). The second INSERT waits for the first to commit and then fails, in any
 * number of processes. Moving a booking is ONE UPDATE of its slot, so a failure leaves the old one.
 * Locks are taken in the order account, dealer, slot, booking: also by a branch, and by an account
 * that is being closed (test-drive-closing.ts).
 * Every change stores its message for both sides in the same transaction.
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
import { distanceKm } from "../../../shared/database/distance.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import { isDeadlock, retryDeadlock } from "../../../shared/database/retry-deadlock.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { NEARBY_RADIUS_KM } from "../../../shared/domain/nearby.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import { SlotBookedError, SlotOverlapError, SlotTakenError } from "../errors/test-drive.errors.js";
import {
  MAX_UPCOMING,
  TEST_DRIVE_CHANGED,
  type Appointment,
  type BookingFacts,
  type BranchSlots,
  type DemoCar,
  type NewBooking,
  type NewSlots,
  type OpenSlot,
  type SlotFacts,
  type TestDrive,
  type TestDriveChange,
  type TestDriveChanged,
  type TestDriveNews,
} from "../models/test-drive.model.js";
import type { BranchChange, TestDriveRepository } from "./test-drive.repository.js";

const variantName = (id: string) => `
  (SELECT concat_ws(' ', c.name, m.name, x.name)
     FROM variants x JOIN models m ON m.id = x.model_id JOIN brands c ON c.id = m.brand_id
    WHERE x.id = ${id}) AS "variantName"`;
const TAKEN = `EXISTS (SELECT 1 FROM test_drives t
  WHERE t.slot_id = l.id AND t.status <> 'cancelled' AND t.deleted_at IS NULL)`;

const SQL_OPEN = `
  SELECT b.id AS "branchId", s.id AS "showroomId", s.name AS "showroomName", s.address, s.area,
         ${distanceKm("s", "p")} AS "distanceKm",
         jsonb_agg(jsonb_build_object('id', l.id, 'startsAt', l.starts_at, 'endsAt', l.ends_at,
                                      'car', k.label) ORDER BY l.starts_at, k.label) AS slots
    FROM test_drive_slots l
    JOIN demo_cars k ON k.id = l.demo_car_id AND k.variant_id = $1
    JOIN dealer_branches b ON b.id = l.branch_id AND b.status = 'approved'
    JOIN dealers d ON d.id = b.dealer_id AND d.status = 'approved' AND d.deleted_at IS NULL
    JOIN showrooms s ON s.id = b.showroom_id AND s.is_active
    JOIN pincodes p ON p.pincode = $2
   WHERE l.withdrawn_at IS NULL AND l.starts_at >= $3 AND NOT ${TAKEN}
     AND ${distanceKm("s", "p")} <= $4
   GROUP BY b.id, s.id, p.pincode ORDER BY "distanceKm", s.id LIMIT 20`;

// Other times for this booking: the same car model at the same branch, wherever the buyer is now.
const SQL_OTHER_SLOTS = `
  SELECT l.id, l.starts_at AS "startsAt", l.ends_at AS "endsAt", k.label AS car
    FROM test_drives mine
    JOIN test_drive_slots old ON old.id = mine.slot_id
    JOIN demo_cars was ON was.id = old.demo_car_id
    JOIN test_drive_slots l ON l.branch_id = old.branch_id AND l.withdrawn_at IS NULL
    JOIN demo_cars k ON k.id = l.demo_car_id AND k.variant_id = was.variant_id
    JOIN dealer_branches b ON b.id = l.branch_id AND b.status = 'approved'
    JOIN dealers d ON d.id = b.dealer_id AND d.status = 'approved' AND d.deleted_at IS NULL
    JOIN showrooms s ON s.id = b.showroom_id AND s.is_active
   WHERE mine.user_id = $1 AND mine.id = $2 AND mine.deleted_at IS NULL
     AND l.starts_at >= $3 AND NOT ${TAKEN}
   ORDER BY l.starts_at, k.label LIMIT 200`;

const MINE = `
  SELECT t.id, b.id AS "branchId", s.id AS "showroomId", s.name AS "showroomName",
         s.address AS "showroomAddress", s.phone AS "showroomPhone", k.variant_id AS "variantId",
         ${variantName("k.variant_id")}, l.id AS "slotId", l.starts_at AS "startsAt",
         l.ends_at AS "endsAt", t.status, t.cancelled_by AS "cancelledBy", t.reason, t.version
    FROM test_drives t
    JOIN test_drive_slots l ON l.id = t.slot_id
    JOIN demo_cars k ON k.id = l.demo_car_id
    JOIN dealer_branches b ON b.id = l.branch_id
    JOIN showrooms s ON s.id = b.showroom_id
   WHERE t.user_id = $1 AND t.deleted_at IS NULL`;
const SQL_MINE = `${MINE} ORDER BY l.starts_at DESC, t.id LIMIT $2`;
const SQL_ONE = `${MINE} AND t.id = $2`;

// One at a time per buyer, so that two new bookings together can't pass the limit.
const SQL_ONE_AT_A_TIME = `
  SELECT pg_advisory_xact_lock(hashtextextended('test_drives:' || $1::text, 0))`;
const SQL_BY_KEY = `
  SELECT id, input_hash FROM test_drives WHERE user_id = $1 AND idempotency_key = $2`;
const SQL_UPCOMING = `
  SELECT count(*)::int AS n FROM test_drives t JOIN test_drive_slots l ON l.id = t.slot_id
   WHERE t.user_id = $1 AND t.status = 'confirmed' AND t.deleted_at IS NULL AND l.starts_at > now()`;
// Held until the booking is stored: withdrawing the time, or suspending the dealer, takes its turn.
// The dealer first (branch-access.ts).
const SQL_HOLD_SLOT = `
  SELECT l.starts_at AS "startsAt",
         l.withdrawn_at IS NULL AND b.status = 'approved' AND d.status = 'approved'
           AND d.deleted_at IS NULL AND s.is_active AS bookable,
         l.branch_id AS "branchId", k.variant_id AS "variantId"
    FROM test_drive_slots l
    JOIN demo_cars k ON k.id = l.demo_car_id
    JOIN dealer_branches b ON b.id = l.branch_id
    JOIN dealers d ON d.id = b.dealer_id
    JOIN showrooms s ON s.id = b.showroom_id
   WHERE l.id = $1 FOR SHARE OF d, b, l, s`;
const SQL_BOOK = `
  INSERT INTO test_drives (user_id, idempotency_key, input_hash, slot_id, buyer_name, phone)
  VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`;

// The booking alone, then its slot: joined, one that waited for the row could show the old time.
const SQL_LOCK_MINE = `
  SELECT status, version, slot_id FROM test_drives
   WHERE id = $2 AND user_id = $1 AND deleted_at IS NULL FOR UPDATE`;
const SQL_LOCK = `
  SELECT status, version, slot_id FROM test_drives
   WHERE id = $1 AND deleted_at IS NULL AND ($2::uuid IS NULL OR assigned_to = $2) FOR UPDATE`;
const SQL_SLOT_OF = `
  SELECT l.starts_at AS "startsAt", l.branch_id AS "branchId", k.variant_id AS "variantId"
    FROM test_drive_slots l JOIN demo_cars k ON k.id = l.demo_car_id WHERE l.id = $1`;
const SQL_CHANGE = `
  UPDATE test_drives SET status = $2, cancelled_by = $3, reason = $4, version = version + 1,
                         updated_at = now()
   WHERE id = $1 RETURNING version`;
const SQL_MOVE = `
  UPDATE test_drives SET slot_id = $2, version = version + 1, updated_at = now()
   WHERE id = $1 RETURNING version`;

const SQL_DEMO_CARS = `
  SELECT k.id, k.variant_id AS "variantId", ${variantName("k.variant_id")}, k.label
    FROM demo_cars k WHERE k.branch_id = $1 AND k.withdrawn_at IS NULL ORDER BY k.label, k.id`;
const SQL_ADD_CAR = `
  INSERT INTO demo_cars (branch_id, variant_id, label, created_by)
  SELECT $1, v.id, $3, $4 FROM variants v
    JOIN models m ON m.id = v.model_id JOIN showrooms s ON s.brand_id = m.brand_id
   WHERE v.id = $2 AND s.id = $5 RETURNING id`;
const SQL_LOCK_CAR = `
  SELECT id FROM demo_cars WHERE id = $1 AND branch_id = $2 AND withdrawn_at IS NULL FOR UPDATE`;
const SQL_WITHDRAW_CAR = `UPDATE demo_cars SET withdrawn_at = now() WHERE id = $1`;
// Locked, so that a buyer who is booking one of them is seen, or finds it gone.
const SQL_LOCK_SLOTS = `
  SELECT id FROM test_drive_slots
   WHERE branch_id = $1 AND withdrawn_at IS NULL AND starts_at > now()
     AND (demo_car_id = $2::uuid OR id = $3::uuid)
   ORDER BY id FOR UPDATE`;
const SQL_ANY_BOOKED = `
  SELECT 1 FROM test_drives
   WHERE slot_id = ANY($1::uuid[]) AND status = 'confirmed' AND deleted_at IS NULL LIMIT 1`;
const SQL_WITHDRAW_SLOTS = `
  UPDATE test_drive_slots SET withdrawn_at = now() WHERE id = ANY($1::uuid[])`;
const SQL_ADD_SLOTS = `
  INSERT INTO test_drive_slots (branch_id, demo_car_id, starts_at, ends_at, created_by)
  SELECT $1, $2, at, at + make_interval(mins => $4), $5 FROM unnest($3::timestamptz[]) AS at`;

const SQL_APPOINTMENTS = `
  SELECT l.id AS "slotId", l.starts_at AS "startsAt", l.ends_at AS "endsAt", k.id AS "demoCarId",
         k.label AS car, ${variantName("k.variant_id")},
         CASE WHEN t.id IS NOT NULL THEN jsonb_build_object(
           'id', t.id, 'buyerName', t.buyer_name, 'status', t.status, 'version', t.version,
           'assignedTo', (SELECT jsonb_build_object('membershipId', a.id,
                                                    'name', coalesce(a.display_name, d.contact_name))
                            FROM dealer_memberships a JOIN dealers d ON d.id = a.dealer_id
                           WHERE a.id = t.assigned_to AND a.deleted_at IS NULL)) END AS booking
    FROM test_drive_slots l
    JOIN demo_cars k ON k.id = l.demo_car_id
    LEFT JOIN test_drives t ON t.slot_id = l.id AND t.status <> 'cancelled' AND t.deleted_at IS NULL
   WHERE l.branch_id = $1 AND l.withdrawn_at IS NULL
     AND l.starts_at >= $2::date::timestamp AT TIME ZONE 'Asia/Kolkata'
     AND l.starts_at < ($3::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'
     AND ($4::uuid IS NULL OR t.assigned_to = $4)
   ORDER BY l.starts_at, k.label, l.id`;
const SQL_BRANCH_OF = `
  SELECT l.branch_id FROM test_drives t JOIN test_drive_slots l ON l.id = t.slot_id
   WHERE t.id = $1 AND t.deleted_at IS NULL`;
const SQL_PHONE = `
  SELECT phone FROM test_drives
   WHERE id = $1 AND deleted_at IS NULL AND status = 'confirmed'
     AND ($2::uuid IS NULL OR assigned_to = $2)`;
const SQL_ASSIGN = `UPDATE test_drives SET assigned_to = $2 WHERE id = $1`;

const SQL_NEWS = `
  SELECT t.user_id AS "userId", l.branch_id AS "branchId", t.assigned_to AS "assignedTo",
         s.name AS "showroomName", ${variantName("k.variant_id")}, l.starts_at AS "startsAt", t.reason
    FROM test_drives t
    JOIN test_drive_slots l ON l.id = t.slot_id
    JOIN demo_cars k ON k.id = l.demo_car_id
    JOIN dealer_branches b ON b.id = l.branch_id
    JOIN showrooms s ON s.id = b.showroom_id
   WHERE t.id = $1 AND t.version = $2
     -- The branch hears of a cancelled one also when the buyer's account is gone since.
     AND (t.deleted_at IS NULL OR t.cancelled_by = 'buyer')`;

const UNIQUE_VIOLATION = "23505";
const EXCLUSION_VIOLATION = "23P01";

type BookingRow = { status: BookingFacts["status"]; version: number; slot_id: string };
type SlotRow = SlotFacts & { branchId: string; variantId: string };

export class PostgresTestDriveRepository implements TestDriveRepository {
  constructor(private readonly pool: Pool) {}

  async openSlots(variantId: string, pincode: string, notBefore: Date): Promise<BranchSlots[]> {
    const values = [variantId, pincode, notBefore, NEARBY_RADIUS_KM];
    return (await this.pool.query<BranchSlots>(SQL_OPEN, values)).rows;
  }

  async otherSlots(userId: string, id: string, notBefore: Date): Promise<OpenSlot[]> {
    const { rows } = await this.pool.query<
      Omit<OpenSlot, "startsAt" | "endsAt"> & { startsAt: Date; endsAt: Date }
    >(SQL_OTHER_SLOTS, [userId, id, notBefore]);
    return rows.map((row) => ({
      ...row,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
    }));
  }

  async listMine(userId: string, limit: number): Promise<TestDrive[]> {
    return (await this.pool.query<TestDrive>(SQL_MINE, [userId, limit])).rows;
  }

  async findMine(userId: string, id: string): Promise<TestDrive | null> {
    return (await this.pool.query<TestDrive>(SQL_ONE, [userId, id])).rows[0] ?? null;
  }

  async book(
    userId: string,
    key: string,
    inputHash: string,
    booking: NewBooking,
    check: (slot: SlotFacts) => void,
  ) {
    return this.takingASlot(() =>
      withOpenAccount(this.pool, userId, async (client) => {
        await client.query(SQL_ONE_AT_A_TIME, [userId]);
        const earlier = await client.query<{ id: string; input_hash: string }>(SQL_BY_KEY, [
          userId,
          key,
        ]);
        if (earlier.rows[0]) {
          return { id: earlier.rows[0].id, inputHash: earlier.rows[0].input_hash, created: false };
        }
        const upcoming = await client.query<{ n: number }>(SQL_UPCOMING, [userId]);
        if ((upcoming.rows[0]?.n ?? 0) >= MAX_UPCOMING) return "too_many" as const;
        const slot = (await client.query<SlotRow>(SQL_HOLD_SLOT, [booking.slotId])).rows[0];
        if (!slot) return "no_slot" as const;
        check(slot);
        const made = await client.query<{ id: string }>(SQL_BOOK, [
          ...[userId, key, inputHash, booking.slotId, booking.buyerName, booking.phone],
        ]);
        const id = made.rows[0]?.id;
        if (!id) throw new Error("INSERT … RETURNING returned no row");
        await announce(client, id, 1, "booked");
        return { id, inputHash, created: true };
      }),
    );
  }

  cancel(
    userId: string,
    id: string,
    version: number,
    check: (booking: BookingFacts) => void,
  ): Promise<boolean> {
    return withOpenAccount(this.pool, userId, async (client) => {
      const row = (await client.query<BookingRow>(SQL_LOCK_MINE, [userId, id])).rows[0];
      if (!row) return false;
      if (row.status === "cancelled" && row.version === version + 1) return true;
      check(await factsOf(client, row));
      const values = [id, "cancelled", "buyer", null];
      await announce(client, id, await change(client, SQL_CHANGE, values), "cancelled_by_buyer");
      return true;
    });
  }

  reschedule(
    userId: string,
    id: string,
    { slotId }: { slotId: string },
    check: (booking: BookingFacts, slot: SlotFacts) => void,
  ) {
    return this.takingASlot(() =>
      withOpenAccount(this.pool, userId, async (client) => {
        // The new time and its dealer before the booking: a dealer who leaves locks them in this order.
        const slot = (await client.query<SlotRow>(SQL_HOLD_SLOT, [slotId])).rows[0];
        const row = (await client.query<BookingRow>(SQL_LOCK_MINE, [userId, id])).rows[0];
        if (!row) return "not_found" as const;
        if (row.slot_id === slotId && row.status === "confirmed") return "moved" as const;
        const from = (await client.query<SlotRow>(SQL_SLOT_OF, [row.slot_id])).rows[0];
        // Their consent was for this showroom.
        if (!slot || slot.branchId !== from?.branchId || slot.variantId !== from.variantId) {
          return "no_slot" as const;
        }
        check({ status: row.status, version: row.version, startsAt: from.startsAt }, slot);
        await announce(client, id, await change(client, SQL_MOVE, [id, slotId]), "moved");
        return "moved" as const;
      }),
    );
  }

  async demoCars(userId: string, branchId: string): Promise<DemoCar[]> {
    await branchAccess(this.pool, userId, branchId, "manager");
    return (await this.pool.query<DemoCar>(SQL_DEMO_CARS, [branchId])).rows;
  }

  addDemoCar(
    userId: string,
    branchId: string,
    { variantId, label }: { variantId: string; label: string },
  ): Promise<string | null> {
    return withTransaction(this.pool, async (client) => {
      const { showroomId } = await holdBranchAccess(client, userId, branchId, "manager");
      const values = [branchId, variantId, label, userId, showroomId];
      return (await client.query<{ id: string }>(SQL_ADD_CAR, values)).rows[0]?.id ?? null;
    });
  }

  withdrawDemoCar(userId: string, branchId: string, id: string): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      await holdBranchAccess(client, userId, branchId, "manager");
      if ((await client.query(SQL_LOCK_CAR, [id, branchId])).rowCount === 0) return false;
      await withdrawFreeSlots(client, [branchId, id, null]);
      await client.query(SQL_WITHDRAW_CAR, [id]);
      return true;
    });
  }

  async addSlots(
    userId: string,
    branchId: string,
    { demoCarId, startsAt, minutes }: NewSlots,
  ): Promise<number | null> {
    try {
      return await withTransaction(this.pool, async (client) => {
        await holdBranchAccess(client, userId, branchId, "manager");
        const car = await client.query(SQL_LOCK_CAR, [demoCarId, branchId]);
        if (car.rowCount === 0) return null;
        const values = [branchId, demoCarId, startsAt, minutes, userId];
        return (await client.query(SQL_ADD_SLOTS, values)).rowCount ?? 0;
      });
    } catch (error) {
      if (codeOf(error) === EXCLUSION_VIOLATION) throw new SlotOverlapError();
      throw error;
    }
  }

  withdrawSlot(userId: string, branchId: string, id: string): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      await holdBranchAccess(client, userId, branchId, "manager");
      return (await withdrawFreeSlots(client, [branchId, null, id])) > 0;
    });
  }

  async appointments(
    userId: string,
    branchId: string,
    from: string,
    to: string,
  ): Promise<Appointment[]> {
    const access = await branchAccess(this.pool, userId, branchId);
    const values = [branchId, from, to, onlyAssignedTo(access)];
    return (await this.pool.query<Appointment>(SQL_APPOINTMENTS, values)).rows;
  }

  changeByBranch(
    userId: string,
    id: string,
    input: BranchChange,
    check: (booking: BookingFacts) => void,
  ): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      const access = await holdBranchAccess(client, userId, await branchOf(client, id));
      const values = [id, onlyAssignedTo(access)];
      const row = (await client.query<BookingRow>(SQL_LOCK, values)).rows[0];
      if (!row) return false;
      check(await factsOf(client, row));
      if (input.action !== "cancel") {
        await change(client, SQL_CHANGE, [id, input.action, null, null]);
        return true;
      }
      const cancelled = [id, "cancelled", "branch", input.reason];
      const version = await change(client, SQL_CHANGE, cancelled);
      await announce(client, id, version, "cancelled_by_branch");
      return true;
    });
  }

  viewContact(userId: string, id: string): Promise<{ phone: string } | null> {
    return withTransaction(this.pool, async (client) => {
      const branchId = await branchOf(client, id);
      const access = await holdBranchAccess(client, userId, branchId);
      const { rows } = await client.query<{ phone: string }>(SQL_PHONE, [
        id,
        onlyAssignedTo(access),
      ]);
      if (!rows[0]) return null;
      await recordActivity(client, {
        by: userId,
        action: "test_drive.contact_viewed",
        entity: "test_drive",
        entityId: id,
        details: { branchId },
      });
      return { phone: rows[0].phone };
    });
  }

  assign(userId: string, id: string, membershipId: string | null): Promise<void> {
    return withTransaction(this.pool, async (client) => {
      const branchId = await branchOf(client, id);
      const access = await holdBranchAccess(client, userId, branchId, "manager");
      const work = { kind: "test_drive", id, membershipId } as const;
      await assignWork(client, access, SQL_ASSIGN, work);
    });
  }

  /** Null once it changed again: that change has its own message. */
  async news({ testDriveId, version }: TestDriveChanged): Promise<TestDriveNews | null> {
    const values = [testDriveId, version];
    return (await this.pool.query<TestDriveNews>(SQL_NEWS, values)).rows[0] ?? null;
  }

  private async takingASlot<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await retryDeadlock(work);
    } catch (error) {
      const { constraint } = error as { constraint?: string };
      const taken = codeOf(error) === UNIQUE_VIOLATION && constraint === "test_drives_slot_idx";
      // Two buyers swapping times wait for each other, and Postgres ends one of them.
      if (taken || isDeadlock(error)) throw new SlotTakenError();
      throw error;
    }
  }
}

const codeOf = (error: unknown) => (error as { code?: string }).code;

async function branchOf(client: PoolClient, id: string): Promise<string> {
  const { rows } = await client.query<{ branch_id: string }>(SQL_BRANCH_OF, [id]);
  if (!rows[0]) throw notYourBranch();
  return rows[0].branch_id;
}

async function factsOf(client: PoolClient, row: BookingRow): Promise<BookingFacts> {
  const slot = (await client.query<SlotRow>(SQL_SLOT_OF, [row.slot_id])).rows[0];
  if (!slot) throw new Error("a booking without its slot");
  return { status: row.status, version: row.version, startsAt: slot.startsAt };
}

async function change(client: PoolClient, sql: string, values: unknown[]): Promise<number> {
  const version = (await client.query<{ version: number }>(sql, values)).rows[0]?.version;
  if (version === undefined) throw new Error("the booking this transaction locked is missing");
  return version;
}

export async function announce(
  client: PoolClient,
  testDriveId: string,
  version: number,
  what: TestDriveChange,
): Promise<void> {
  const payload = { testDriveId, version, change: what } satisfies TestDriveChanged;
  await addToOutbox(client, { kind: TEST_DRIVE_CHANGED, payload });
}

async function withdrawFreeSlots(
  client: PoolClient,
  which: [branchId: string, demoCarId: string | null, slotId: string | null],
): Promise<number> {
  const ids = (await client.query<{ id: string }>(SQL_LOCK_SLOTS, which)).rows.map((r) => r.id);
  if (((await client.query(SQL_ANY_BOOKED, [ids])).rowCount ?? 0) > 0) throw new SlotBookedError();
  await client.query(SQL_WITHDRAW_SLOTS, [ids]);
  return ids.length;
}
