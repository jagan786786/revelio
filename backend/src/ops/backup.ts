/**
 * Backups, and proof that they work (docs/operations.md):
 *
 *   npm run db:backup -- fairquote-2026-12-24.dump
 *       DATABASE_URL → the dump, and next to it ….dump.json: what it holds (manifest.ts)
 *   npm run db:verify-restore -- fairquote-2026-12-24.dump
 *       restores it into the EMPTY database RESTORE_DATABASE_URL and compares. Exit code 1 if
 *       anything differs.
 *
 * Needs pg_dump and pg_restore of the server's major version on this machine: an older pg_dump
 * refuses, and a newer pg_restore sends settings the server doesn't know.
 */
import { execFile, spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import type { PoolClient } from "pg";
import { createPool } from "../shared/database/pool.js";
import { compareManifests, takeManifest, type Manifest } from "./manifest.js";

/** Runs a Postgres tool. The address goes in its environment, where `ps` can't show it. */
function run(command: string, args: string[], databaseUrl: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: { ...process.env, ...connectionEnv(databaseUrl) },
      stdio: ["ignore", "ignore", "inherit"],
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} failed (exit code ${String(code)})`));
    });
  });
}

/** Says so before anything is written, instead of failing halfway through a restore. */
async function assertSameVersion(command: string, client: PoolClient): Promise<void> {
  const { stdout } = await promisify(execFile)(command, ["--version"]);
  const { rows } = await client.query<{ major: number }>(
    "SELECT current_setting('server_version_num')::int / 10000 AS major",
  );
  const [ours, servers] = [Number(/\d+/.exec(stdout)?.[0]), rows[0]?.major];
  if (ours !== servers) {
    throw new Error(
      `${command} is version ${String(ours)} and the server ${String(servers)}. ` +
        `Install PostgreSQL ${String(servers)}'s client tools and put them first in PATH.`,
    );
  }
}

function connectionEnv(databaseUrl: string): Record<string, string> {
  const url = new URL(databaseUrl);
  const sslmode = url.searchParams.get("sslmode");
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    ...(sslmode && { PGSSLMODE: sslmode }),
  };
}

/** A read-only look at one moment of the database, without the API's 5-second limit. */
async function onSnapshot<T>(url: string, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const pool = createPool({ connectionString: url, max: 1 });
  try {
    const client = await pool.connect();
    try {
      await client.query("SET statement_timeout = 0");
      await client.query("SET TimeZone = 'UTC'"); // so dates read the same on both servers
      await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return await work(client);
    } finally {
      client.release(true);
    }
  } finally {
    await pool.end();
  }
}

export async function backup(databaseUrl: string, file: string): Promise<Manifest> {
  return onSnapshot(databaseUrl, async (client) => {
    await assertSameVersion("pg_dump", client);
    // pg_dump reads the very snapshot the manifest is taken from, whatever is saved meanwhile.
    const { rows } = await client.query<{ id: string }>("SELECT pg_export_snapshot() AS id");
    const manifest = await takeManifest(client);
    const snapshot = `--snapshot=${rows[0]?.id ?? ""}`;
    await run(
      "pg_dump",
      ["--format=custom", "--no-owner", snapshot, `--file=${file}`],
      databaseUrl,
    );
    await writeFile(`${file}.json`, JSON.stringify(manifest, null, 2));
    return manifest;
  });
}

/** Returns what differs; empty = accept the restore. */
export async function verifyRestore(restoreUrl: string, file: string): Promise<string[]> {
  const manifest = JSON.parse(await readFile(`${file}.json`, "utf8")) as Manifest;
  const tables = await onSnapshot(restoreUrl, async (client) => {
    await assertSameVersion("pg_restore", client);
    const { rowCount } = await client.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = 'public'",
    );
    return rowCount;
  });
  if (tables) throw new Error("RESTORE_DATABASE_URL isn't empty. Restore into a new database.");
  const { PGDATABASE = "" } = connectionEnv(restoreUrl);
  const args = ["--no-owner", "--exit-on-error", `--dbname=${PGDATABASE}`, file];
  await run("pg_restore", args, restoreUrl);
  return compareManifests(
    manifest,
    await onSnapshot(restoreUrl, (client) => takeManifest(client, manifest.asOf)),
  );
}
