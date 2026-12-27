import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AUTHORED_TABLES,
  ERASED_AUTHOR,
  PERSONAL_DATA_TABLES,
  PostgresPersonalDataStore,
  REVIEWED_TABLES,
} from "../../../../src/features/account/repositories/personal-data.pg-repository.js";

import { lockOpenAccounts } from "../../../../src/shared/database/open-account.js";
import { createPool } from "../../../../src/shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../../src/shared/testing/database.js";

import {
  PostgresEnquiryRepository,
  PostgresNotificationRepository,
  PostgresPriceCheckRepository,
} from "../../../../src/testing/account-writes.js";

describe("account persistence", () => {
  let database: TestDatabase;
  let url: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    url = database.url;
  });
  afterAll(async () => {
    await database.drop();
  });

  it("privacy: every user_id / created_by table is covered, and every user table soft-deletes", async () => {
    const tablesWith = async (column: string) =>
      (
        await database.pool.query<{ table_name: string }>(
          `SELECT DISTINCT table_name FROM information_schema.columns
            WHERE table_schema = current_schema() AND column_name = $1`,
          [column],
        )
      ).rows
        .map((r) => r.table_name)
        .sort();
    const userTables = await tablesWith("user_id");
    expect(userTables).toEqual(Object.keys(PERSONAL_DATA_TABLES).sort());
    expect(await tablesWith("created_by")).toEqual(Object.keys(AUTHORED_TABLES).sort());
    const reviewed = Object.entries(REVIEWED_TABLES);
    for (const by of new Set(reviewed.map(([, one]) => one.by))) {
      const covered = reviewed.filter(([, one]) => one.by === by).map(([table]) => table);
      expect(await tablesWith(by)).toEqual(covered.sort());
    }
    const softDeletable = await tablesWith("deleted_at");
    for (const table of userTables) expect(softDeletable).toContain(table);
  });

  it("privacy: finishes an account that an older API closed without knowing a table", async () => {
    await database.pool.query(
      `INSERT INTO accounts (user_id, deleted_at)
       VALUES ('user_left', '2026-12-01'), ('user_open', NULL)`,
    );
    await database.pool.query(
      `INSERT INTO showroom_contact_entries (showroom_id, channel, contact_version, created_by)
       SELECT min(id), 'email', entry.version, who FROM showrooms,
              (VALUES (91, 'user_left'), (92, 'user_open')) AS entry (version, who)
        GROUP BY entry.version, who`,
    );
    const store = new PostgresPersonalDataStore(database.pool);
    expect(await store.finishClosedAccounts()).toBe(1);
    expect(await store.finishClosedAccounts()).toBe(0);
    const { rows } = await database.pool.query(
      "SELECT created_by FROM showroom_contact_entries ORDER BY contact_version",
    );
    expect(rows).toEqual([{ created_by: ERASED_AUTHOR }, { created_by: "user_open" }]);
  });

  it("privacy: closing also blanks what was deleted before, in accounts closed long ago too", async () => {
    const add = async (user: string) => {
      await database.pool.query(
        `WITH dealer AS (
           INSERT INTO dealers (user_id, idempotency_key, input_hash, business_name, gstin,
                                contact_name, contact_phone, evidence_ref)
           VALUES ('owner_of_' || $1, 'dealer-key-1', 'h', 'Some Motors', '36ABCDE1234F1Z5',
                   'Ravi Kumar', '+914023456702', 'papers 1') RETURNING id),
         branch AS (
           INSERT INTO dealer_branches (dealer_id, showroom_id, created_by)
           SELECT id, 'deccan-auto', 'someone' FROM dealer RETURNING id, dealer_id)
         INSERT INTO dealer_memberships (dealer_id, branch_id, user_id, role, display_name, deleted_at)
         SELECT dealer_id, id, $1, 'agent', 'Asha Rao', '2026-12-01' FROM branch`,
        [user],
      );
      await database.pool.query(
        `INSERT INTO saved_quotes (user_id, idempotency_key, name, variant_id, current_version, deleted_at)
         VALUES ($1, 'saved-key-1', 'Asha''s quote', 'thar-lx-4wd-at', 1, '2026-12-01')`,
        [user],
      );
    };
    await add("user_left_a_branch");
    await add("user_closed_before");
    await database.pool.query(
      "INSERT INTO accounts (user_id, deleted_at) VALUES ('user_closed_before', '2026-12-02')",
    );
    const store = new PostgresPersonalDataStore(database.pool);
    await store.softDelete("user_left_a_branch");
    expect(await store.finishClosedAccounts()).toBe(1); // what an earlier version left
    expect(await store.finishClosedAccounts()).toBe(0);
    const { rows } = await database.pool.query(
      `SELECT display_name AS name, deleted_at::date::text AS day FROM dealer_memberships
        WHERE user_id IN ('user_left_a_branch', 'user_closed_before')
       UNION SELECT name, deleted_at::date::text FROM saved_quotes
        WHERE user_id IN ('user_left_a_branch', 'user_closed_before')`,
    );
    expect(rows).toEqual([{ name: null, day: "2026-12-01" }]);
  });

  it("privacy: an admin's entries are exported, and kept but unlinked on erasure", async () => {
    await database.pool.query(
      `UPDATE showroom_offers SET created_by = 'user_admin_x' WHERE id = (SELECT min(id) FROM showroom_offers)`,
    );
    await database.pool.query(
      `INSERT INTO offer_reviews (offer_id, reviewed_version, decision, reviewer_id, evidence_ref)
       SELECT min(id), 99, 'approved', 'user_admin_x', 'secret-proforma' FROM showroom_offers`,
    );
    const store = new PostgresPersonalDataStore(database.pool);
    const exported = await store.export("user_admin_x");
    expect(exported.showroom_offers_entered_by_you).toHaveLength(1);
    expect(exported.offer_reviews_reviewed_by_you).toHaveLength(1);
    expect(JSON.stringify(exported)).not.toContain("secret-proforma");

    const before = await database.pool.query("SELECT count(*)::int AS n FROM showroom_offers");
    expect(await store.softDelete("user_admin_x")).toMatchObject({ showroom_offers_unlinked: 1 });
    const after = await database.pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM showroom_offers",
    );
    expect(after.rows[0]?.n).toBe((before.rows[0] as { n: number }).n);
    const left = await database.pool.query(
      "SELECT 1 FROM showroom_offers WHERE created_by = 'user_admin_x'",
    );
    expect(left.rowCount).toBe(0);
    const reviewer = await database.pool.query(
      "SELECT reviewer_id FROM offer_reviews WHERE reviewed_version = 99",
    );
    expect(reviewer.rows).toEqual([{ reviewer_id: ERASED_AUTHOR }]);
    const unlinked = await database.pool.query(
      "SELECT 1 FROM showroom_offers WHERE created_by = $1",
      [ERASED_AUTHOR],
    );
    expect(unlinked.rowCount).toBeGreaterThan(0);
  });

  it("privacy: closing an account soft-deletes one person's rows, all or nothing", async () => {
    const store = new PostgresPersonalDataStore(database.pool);

    await database.pool.query(
      "INSERT INTO price_checks (user_id,variant_id,pincode,owner_type,payment,fair_low_paise,fair_high_paise) VALUES ('user_hist','thar-lx-4wd-at','500084','individual','cash',100,200),('user_far','thar-lx-4wd-at','500084','individual','cash',100,200)",
    );
    await database.pool.query(
      "INSERT INTO notifications (user_id,kind,title,body,link,dedupe_key) VALUES ('user_hist','new_quote','Price','New offer','/compare','test')",
    );
    const exported = await store.export("user_hist");
    expect(exported.price_checks).toHaveLength(1);
    expect(exported.notifications).toHaveLength(1);

    expect(await store.softDelete("user_hist")).toMatchObject({
      price_checks: 1,
      notifications: 1,
    });
    const after = await store.export("user_hist");
    expect(Object.values(after).every((rows) => rows.length === 0)).toBe(true);
    // Nothing removed: the rows are still there, marked deleted.
    const kept = await database.pool.query(
      "SELECT 1 FROM price_checks WHERE user_id = 'user_hist' AND deleted_at IS NOT NULL",
    );
    expect(kept.rowCount).toBe(1);
    expect((await store.export("user_far")).price_checks).toHaveLength(1);
    // Repeating changes nothing.
    expect(await store.softDelete("user_hist")).toMatchObject({
      price_checks: 0,
      notifications: 0,
    });
    // The account is marked closed, so access control refuses its remaining tokens.
    expect(await store.isClosed("user_hist")).toBe(true);
    expect(await store.isClosed("user_far")).toBe(false);
  });

  it("privacy: a closed account's enquiries keep the row but lose name, number and message", async () => {
    await database.pool.query(
      `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                              preferred_contact, message, consented_at)
       VALUES ('user_closing', 'closing-key-01', 'deccan-auto', 'thar-lx-4wd-at', 'Sai',
               '+919849012345', 'call', 'Call after 6', now())`,
    );
    await new PostgresPersonalDataStore(database.pool).softDelete("user_closing");
    const { rows } = await database.pool.query<{
      buyer_name: string | null;
      phone: string | null;
      message: string | null;
      deleted_at: Date | null;
    }>(
      "SELECT buyer_name, phone, message, deleted_at FROM enquiries WHERE user_id = 'user_closing'",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ buyer_name: null, phone: null, message: null });
    expect(rows[0]?.deleted_at).toBeInstanceOf(Date);
    const enquiries = new PostgresEnquiryRepository(database.pool);
    expect(await enquiries.listForUser("user_closing", 10)).toEqual([]);
    const inbox = await enquiries.listAll(
      { status: null, search: null, showroomId: null },
      null,
      500,
    );
    expect(inbox.some((e) => e.message === "Call after 6")).toBe(false);
  });

  describe("closing an account while its owner's requests are still arriving", () => {
    const check = {
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      ownerType: "individual",
      payment: "cash",
      fairLowPaise: 100,
      fairHighPaise: 200,
    } as const;
    const preferences = {
      priceDrops: true,
      enquiryUpdates: true,
      weeklyDigest: false,
      whatsappTips: false,
    };
    const enquiry = (userId: string) => ({
      userId,
      idempotencyKey: `race-key-${userId}`,
      showroomId: "deccan-auto",
      variantId: "thar-lx-4wd-at",
      offerId: null,
      buyerName: "Asha",
      phone: "+919849012345",
      preferredContact: "call" as const,
      message: null,
    });
    const liveRows = async (userId: string) => {
      const { rows } = await database.pool.query<{ n: number }>(
        `SELECT ((SELECT count(*) FROM price_checks WHERE user_id = $1 AND deleted_at IS NULL)
               + (SELECT count(*) FROM enquiries WHERE user_id = $1 AND deleted_at IS NULL)
               + (SELECT count(*) FROM notifications WHERE user_id = $1 AND deleted_at IS NULL)
               + (SELECT count(*) FROM notification_preferences
                   WHERE user_id = $1 AND deleted_at IS NULL))::int AS n`,
        [userId],
      );
      return rows[0]?.n;
    };
    const isWaiting = async (work: Promise<unknown>) =>
      (await Promise.race([
        work.then(
          () => "done",
          () => "done",
        ),
        new Promise((resolve) => setTimeout(resolve, 150, "waiting")),
      ])) === "waiting";

    it("a write that is first is swept up with the rest", async () => {
      const second = createPool({ connectionString: url });
      const writer = await second.connect();
      try {
        await writer.query("BEGIN");
        expect(await lockOpenAccounts(writer, ["user_race_a"])).toEqual(["user_race_a"]);
        await writer.query(
          `INSERT INTO price_checks (user_id, variant_id, pincode, owner_type, payment,
                                     fair_low_paise, fair_high_paise)
           VALUES ('user_race_a', 'thar-lx-4wd-at', '500084', 'individual', 'cash', 1, 2)`,
        );
        const closing = new PostgresPersonalDataStore(database.pool).softDelete("user_race_a");
        expect(await isWaiting(closing)).toBe(true);
        await writer.query("COMMIT");
        expect(await closing).toMatchObject({ price_checks: 1 });
        expect(await liveRows("user_race_a")).toBe(0);
      } finally {
        writer.release();
        await second.end();
      }
    });

    it("a write that is second waits, then saves nothing", async () => {
      const userId = "user_race_b";
      await new PostgresPriceCheckRepository(database.pool).save(userId, check);
      const second = createPool({ connectionString: url });
      const closer = await second.connect();
      try {
        await closer.query("BEGIN");
        await closer.query("UPDATE accounts SET deleted_at = now() WHERE user_id = $1", [userId]);
        await closer.query("UPDATE price_checks SET deleted_at = now() WHERE user_id = $1", [
          userId,
        ]);
        const notifications = new PostgresNotificationRepository(database.pool);
        const writes = [
          new PostgresPriceCheckRepository(database.pool).save(userId, check),
          new PostgresEnquiryRepository(database.pool).createOnce(enquiry(userId)),
          notifications.savePreferences(userId, preferences),
          notifications.addEnquiryUpdate(userId, {
            kind: "enquiry_update",
            title: "Passed on",
            body: "Your enquiry was passed on.",
            link: null,
            dedupeKey: "race",
          }),
        ];
        const settled = Promise.allSettled(writes);
        expect(await Promise.all(writes.map(isWaiting))).toEqual([true, true, true, true]);
        await closer.query("COMMIT");
        const results = await settled;
        for (const result of results.slice(0, 3)) {
          expect(result).toMatchObject({ status: "rejected", reason: { code: "account_closed" } });
        }
        expect(results[3]).toEqual({ status: "fulfilled", value: false });
        expect(await liveRows(userId)).toBe(0);
      } finally {
        closer.release();
        await second.end();
      }
    });
  });
});
