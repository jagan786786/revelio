import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { StatusMove } from "../../../../src/features/enquiries/models/enquiry.model.js";
import { PostgresEnquiryRepository } from "../../../../src/features/enquiries/repositories/enquiry.pg-repository.js";
import { createPool } from "../../../../src/shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../../src/shared/testing/database.js";

const move = { to: "sent", from: ["new"], closeReason: null, by: "admin" } satisfies StatusMove;

describe("enquiries persistence", () => {
  let database: TestDatabase;
  let url: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    url = database.url;
  });
  afterAll(async () => {
    await database.drop();
  });

  it("inbox: of two admins moving the same enquiry at once, exactly one wins", async () => {
    const { rows } = await database.pool.query<{ id: string }>(
      `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                              preferred_contact, consented_at)
       VALUES ('user_race2', 'race-key-0001', 'deccan-auto', 'thar-lx-4wd-at', 'Sai', '+919849012345', 'call', now())
       RETURNING id`,
    );
    const id = rows[0]?.id ?? "";
    const second = createPool({ connectionString: url });
    try {
      const results = await Promise.all([
        new PostgresEnquiryRepository(database.pool).changeStatus(id, move),
        new PostgresEnquiryRepository(second).changeStatus(id, move),
      ]);
      expect(results.map((r) => r.outcome).sort()).toEqual(["changed", "not_allowed"]);
    } finally {
      await second.end();
    }
    const inbox = await new PostgresEnquiryRepository(database.pool).listAll(
      { status: "sent", search: null, showroomId: null },
      null,
      10,
    );
    expect(inbox.find((e) => e.id === id)).toMatchObject({ showroomName: "Deccan Auto" });
  });
  const enquiry = {
    userId: "user_race",
    idempotencyKey: "double-click-001",
    showroomId: "deccan-auto",
    variantId: "thar-lx-4wd-at",
    offerId: null,
    buyerName: "Sai",
    phone: "+919849000000",
    preferredContact: "call" as const,
    message: null,
  };

  it("stores ONE enquiry when the same key arrives from two processes at once", async () => {
    const first = new PostgresEnquiryRepository(database.pool);
    const secondPool = createPool({ connectionString: url, max: 2 });
    const second = new PostgresEnquiryRepository(secondPool);
    try {
      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) => (i % 2 ? second : first).createOnce(enquiry)),
      );
      expect(new Set(results.map((r) => r.enquiry.id)).size).toBe(1);
      expect(results.filter((r) => r.created)).toHaveLength(1);
      const { rows } = await database.pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM enquiries WHERE user_id = 'user_race'",
      );
      expect(rows[0]?.n).toBe(1);
    } finally {
      await secondPool.end();
    }
  });

  it("lists a user's enquiries with the showroom's and car's names, and only theirs", async () => {
    const enquiries = new PostgresEnquiryRepository(database.pool);
    await enquiries.createOnce({ ...enquiry, userId: "user_list" });
    const [mine] = await enquiries.listForUser("user_list", 10);
    expect(mine).toMatchObject({ showroomId: "deccan-auto", buyerName: "Sai" });
    expect(mine?.showroomName).toMatch(/\S/);
    expect(mine?.variantName).toMatch(/Thar/);
    await expect(enquiries.listForUser("user_race' OR '1'='1", 10)).resolves.toEqual([]);
  });
});
