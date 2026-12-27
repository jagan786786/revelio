/**
 * Integration-test database: a throwaway Postgres database per test file, migrated and
 * seeded, dropped afterwards. Needs TEST_DATABASE_URL pointing at a role that can CREATE
 * DATABASE (the CI service container and a local superuser both can).
 */
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg, { type Pool } from "pg";
import { withTransaction } from "../database/transaction.js";
import { migrate } from "../database/migrator.js";
import { createPool } from "../database/pool.js";

export type TestDatabase = { pool: Pool; url: string; drop: () => Promise<void> };

/** Database provisioning can take longer than the API's five-second query limit. */
export async function createEmptyDatabase(): Promise<TestDatabase> {
  const adminUrl = process.env.TEST_DATABASE_URL;
  if (!adminUrl) {
    throw new Error("Set TEST_DATABASE_URL to run integration tests (see backend/README.md).");
  }

  const name = `fairquote_test_${randomBytes(6).toString("hex")}`;
  // Database names can't be $1 parameters, so the (internally generated) name is quoted as
  // an identifier, never pasted in raw.
  const quoted = pg.escapeIdentifier(name);
  const createSql = `CREATE DATABASE ${quoted}`;
  const dropSql = `DROP DATABASE IF EXISTS ${quoted} WITH (FORCE)`;
  const admin = new pg.Pool({
    connectionString: adminUrl,
    max: 1,
    statement_timeout: 20_000,
    connectionTimeoutMillis: 5000,
  });
  try {
    await admin.query(createSql);
  } catch (error) {
    await admin.end();
    throw error;
  }
  const url = new URL(adminUrl);
  url.pathname = "/" + name;
  const pool = createPool({ connectionString: url.toString(), max: 4 });
  return {
    pool,
    url: url.toString(),
    drop: async () => {
      try {
        await pool.end();
        await admin.query(dropSql);
      } finally {
        await admin.end();
      }
    },
  };
}

/** Made-up cars, showrooms and quotes. For tests only: nothing in the app can load them. */
const FIXTURES = new URL("./fixtures.sql", import.meta.url);
async function loadFixtures(pool: Pool): Promise<void> {
  const sql = await readFile(FIXTURES, "utf8");
  await withTransaction(pool, (client) => client.query(sql));
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const db = await createEmptyDatabase();
  try {
    await migrate(db.pool);
    await loadFixtures(db.pool);
    return db;
  } catch (error) {
    await db.drop();
    throw error;
  }
}
