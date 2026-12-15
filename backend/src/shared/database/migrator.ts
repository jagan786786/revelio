import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { inTransaction, releaseClient, withTransaction } from "./transaction.js";

/**
 * backend/migrations and backend/seed, resolved the same way from src/ and dist/: this file
 * sits at the same depth under both (src/shared/database/, dist/shared/database/), so if you
 * move it, keep the number of `..` equal to that depth plus one.
 */
export const MIGRATIONS_DIR = fileURLToPath(new URL("../../../migrations", import.meta.url));
export const DEMO_SEED_FILE = fileURLToPath(new URL("../../../seed/demo.sql", import.meta.url));

const MIGRATION_FILE = /^(\d{4})_[a-z0-9_]+\.sql$/;

/** Any constant works; it only has to be the same for every instance of this app. */
const MIGRATION_LOCK_ID = 727_001;

type Migration = { version: string; file: string; sql: string; checksum: string };

/**
 * Applies pending SQL migrations in order, each in its own transaction.
 *
 * - An advisory lock makes concurrent deploys wait instead of racing.
 * - Every applied file's checksum is stored. If an applied migration is edited later the run
 *   stops: migrations are append-only, so a fix goes in a new file.
 *
 * @returns versions applied by this run
 */
export async function migrate(pool: Pool, directory = MIGRATIONS_DIR): Promise<string[]> {
  const migrations = await loadMigrations(directory);
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version     text PRIMARY KEY,
        checksum    text NOT NULL,
        applied_at  timestamptz NOT NULL DEFAULT now()
      )`);

    const { rows } = await client.query<{ version: string; checksum: string }>(
      "SELECT version, checksum FROM schema_migrations",
    );
    const applied = new Map(rows.map((row) => [row.version, row.checksum]));

    const newlyApplied: string[] = [];
    for (const migration of migrations) {
      const checksum = applied.get(migration.version);
      if (checksum === undefined) {
        await inTransaction(client, async () => {
          await client.query(migration.sql);
          await client.query("INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)", [
            migration.version,
            migration.checksum,
          ]);
        });
        newlyApplied.push(migration.version);
      } else if (checksum !== migration.checksum) {
        throw new Error(
          `Migration ${migration.file} was changed after it was applied. ` +
            "Add a new migration instead of editing an old one.",
        );
      }
    }
    return newlyApplied;
  } finally {
    // The advisory lock belongs to this connection's session. If unlocking fails, destroy
    // the connection (which ends the session and frees the lock) instead of returning a
    // connection that still holds it to the pool.
    const unlocked = await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_ID]).then(
      () => true,
      () => false,
    );
    releaseClient(client, unlocked ? undefined : new Error("could not release the migration lock"));
  }
}

/** Loads the demo catalogue. The seed file is idempotent. */
export async function seedDemoData(pool: Pool, file = DEMO_SEED_FILE): Promise<void> {
  const sql = await readFile(file, "utf8");
  await withTransaction(pool, (client) => client.query(sql));
}

async function loadMigrations(directory: string): Promise<Migration[]> {
  const files = (await readdir(directory)).filter((file) => file.endsWith(".sql")).sort();
  const migrations: Migration[] = [];
  for (const file of files) {
    const version = MIGRATION_FILE.exec(file)?.[1];
    if (version === undefined) {
      throw new Error(`Migration file name must look like 0001_description.sql: ${file}`);
    }
    if (migrations.some((migration) => migration.version === version)) {
      throw new Error(`Two migrations share version ${version}`);
    }
    const sql = await readFile(`${directory}/${file}`, "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    migrations.push({ version, file, sql, checksum });
  }
  return migrations;
}
