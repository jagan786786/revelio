import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate, MIGRATIONS_DIR } from "../../../src/shared/database/migrator.js";
import { createPool } from "../../../src/shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "../../../src/shared/testing/database.js";

let database: TestDatabase;
let url: string;

beforeAll(async () => {
  database = await createTestDatabase();
  url = database.url;
});

afterAll(async () => {
  await database.drop();
});

describe("migrations", () => {
  const onOneConnection = async <T>(work: (pool: Pool) => Promise<T>) => {
    const pool = createPool({ connectionString: url, max: 1 });
    try {
      return await work(pool);
    } finally {
      await pool.end();
    }
  };

  it("may run longer than the 5 s limit on requests, which then applies again", async () => {
    const directory = await mkdtemp(join(tmpdir(), "fq-migrations-"));
    try {
      await cp(MIGRATIONS_DIR, directory, { recursive: true });
      await writeFile(join(directory, "9001_slow.sql"), "SELECT pg_sleep(6);");
      await onOneConnection(async (pool) => {
        await expect(migrate(pool, directory)).resolves.toEqual(["9001"]);
        const { rows } = await pool.query<{ statement: string; lock: string }>(
          "SELECT current_setting('statement_timeout') AS statement, current_setting('lock_timeout') AS lock",
        );
        expect(rows[0]).toEqual({ statement: "5s", lock: "0" });
      });
    } finally {
      await rm(directory, { recursive: true });
    }
  });

  it("wait for another deploy that is migrating, instead of failing", async () => {
    const other = await database.pool.connect();
    await other.query("SELECT pg_advisory_lock(727001)");
    const finished = new Promise((resolve) => setTimeout(resolve, 6_000)).then(() =>
      other.query("SELECT pg_advisory_unlock(727001)"),
    );
    try {
      await expect(onOneConnection((pool) => migrate(pool))).resolves.toEqual([]);
    } finally {
      await finished;
      other.release();
    }
  });
});
