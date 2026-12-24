import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backup, verifyRestore } from "../../src/ops/backup.js";
import type { Manifest } from "../../src/ops/manifest.js";
import {
  createEmptyDatabase,
  createTestDatabase,
  type TestDatabase,
} from "../../src/shared/testing/database.js";

/** The tools must be at least as new as the server, or pg_dump refuses. */
const version = (command: string) =>
  Number(/\d+/.exec(spawnSync(command, ["--version"]).stdout.toString())?.[0] ?? 0);
const hasTools = version("pg_dump") >= 16 && version("pg_restore") >= 16;

describe.skipIf(!hasTools)("backup and restore", () => {
  let live: TestDatabase;
  let copy: TestDatabase;
  let folder = "";
  let file = "";
  beforeEach(async () => {
    [live, copy, folder] = await Promise.all([
      createTestDatabase(),
      createEmptyDatabase(),
      mkdtemp(join(tmpdir(), "fairquote-backup-")),
    ]);
    file = join(folder, "live.dump");
  });
  afterEach(async () => {
    await Promise.all([live.drop(), copy.drop(), rm(folder, { recursive: true })]);
  });

  it("restores the same rows, price history and known prices", async () => {
    const manifest = await backup(live.url, file);
    expect(manifest.rows.showroom_offers).toBeGreaterThan(0);
    // The known price is the hand-checked one of test/features/fair-price (reconciliation).
    const [thar] = Object.entries(manifest.knownPrices).filter(([name]) =>
      /^thar-lx-4wd-at, \d+, individual, cash$/.test(name),
    );
    expect(thar?.[1]).toMatchObject({ fixed: { totalPaise: 18_21_650_00 } });
    // Saved after the backup: not in it, and not a difference.
    await live.pool.query("UPDATE showrooms SET is_active = false");
    expect(await verifyRestore(copy.url, file)).toEqual([]);
    // Never over something that is already there.
    await expect(verifyRestore(copy.url, file)).rejects.toThrow(/isn't empty/);
  });

  it("says what differs when the copy isn't the backup", async () => {
    await backup(live.url, file);
    const manifest = JSON.parse(await readFile(`${file}.json`, "utf8")) as Manifest;
    manifest.rows.enquiries = 7;
    manifest.priceHistory = "another";
    const [name] = Object.keys(manifest.knownPrices);
    manifest.knownPrices[name ?? ""] = { fixed: { totalPaise: 1 } };
    await writeFile(`${file}.json`, JSON.stringify(manifest));
    const differences = await verifyRestore(copy.url, file);
    expect(differences).toHaveLength(3);
    expect(differences.join("\n")).toMatch(/enquiries: 7 rows, now 0[^]*history[^]*price differs/);
  });
});
