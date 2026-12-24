import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresPersonalDataStore } from "../../../../src/features/account/repositories/personal-data.pg-repository.js";
import { createPool } from "../../../../src/shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../../src/shared/testing/database.js";

let database: TestDatabase;
let url: string;

beforeAll(async () => {
  database = await createTestDatabase();
  url = database.url;
});

afterAll(async () => {
  await database.drop();
});

async function addEnquiry(userId: string, key: string): Promise<string> {
  const { rows } = await database.pool.query<{ id: string }>(
    `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                            preferred_contact, consented_at)
     VALUES ($1, $2, 'deccan-auto', 'thar-lx-4wd-at', 'Asha', '+919849012345', 'call', now())
     RETURNING id`,
    [userId, key],
  );
  return rows[0]?.id ?? "";
}

describe("data export", () => {
  it("uses one database connection, however many tables there are", async () => {
    await addEnquiry("user_export", "export-key-1");
    const pool = createPool({ connectionString: url, max: 10 });
    try {
      const records = await new PostgresPersonalDataStore(pool).export("user_export");
      expect(records.enquiries).toHaveLength(1);
      expect(records).toHaveProperty("showroom_offers_entered_by_you", []);
      expect(pool.totalCount).toBe(1);
    } finally {
      await pool.end();
    }
  });
});
