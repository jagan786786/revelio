/** 0022 replaces 0021's guess that showrooms had always been what they were that day. */
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pool } from "pg";
import { beforeEach, expect, it } from "vitest";
import { migrate, MIGRATIONS_DIR } from "../../../src/shared/database/migrator.js";
import { createEmptyDatabase } from "../../../src/shared/testing/database.js";

let pool: Pool;
let migrateBefore: (version: string) => Promise<unknown>;
beforeEach(async ({ onTestFinished }) => {
  const db = await createEmptyDatabase();
  onTestFinished(() => db.drop());
  pool = db.pool;
  migrateBefore = async (version) => {
    const earlier = await mkdtemp(join(tmpdir(), "migrations-"));
    onTestFinished(() => rm(earlier, { recursive: true }));
    const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file < version);
    for (const file of files) await cp(join(MIGRATIONS_DIR, file), join(earlier, file));
    await migrate(pool, earlier);
  };
  await migrateBefore("0021");
  await pool.query(
    "INSERT INTO rtos (code, state_code, name, district) VALUES ('TG-07', 'TG', 'Test', 'Test') ON CONFLICT DO NOTHING",
  );
  await pool.query(
    "INSERT INTO pincodes (pincode, locality, rto_code) VALUES ('500084', 'Test', 'TG-07')",
  );
});

const addShowroom = async (id: string, isActive: boolean, daysAgo = 100) => {
  await pool.query(
    `WITH b AS (INSERT INTO brands (name) VALUES ('Test') ON CONFLICT (name)
                DO UPDATE SET name = EXCLUDED.name RETURNING id),
          p AS (SELECT pincode FROM pincodes ORDER BY 1 LIMIT 1)
     INSERT INTO showrooms (id, brand_id, name, address, area, pincode, latitude, longitude, phone,
                            is_active, created_at)
     SELECT $1, b.id, $1, 'Some road 1', 'Area', p.pincode, 17.4, 78.4, '+914012345678', $2,
            now() - make_interval(days => $3) FROM b, p`,
    [id, isActive, daysAgo],
  );
};
const log = (id: string, action: string, details: object, daysAgo: number) =>
  pool.query(
    `INSERT INTO admin_activity (created_by, action, entity_type, entity_id, details, created_at)
     VALUES ('user_admin', $2, 'showroom', $1, $3, now() - make_interval(days => $4))`,
    [id, action, details, daysAgo],
  );
/** Each state, its source and how many days ago it began. */
const history = async (id: string) =>
  (
    await pool.query<{ line: string }>(
      `SELECT concat_ws(' ', coalesce(active::text, '?'), source,
                        extract(day FROM now() - since)) AS line
         FROM showroom_activity WHERE showroom_id = $1 ORDER BY since, id`,
      [id],
    )
  ).rows.map((row) => row.line);

it("takes the past from the admins' log, and says where there is none", async () => {
  await addShowroom("logged", false);
  await log("logged", "showroom.added", { isActive: true }, 100);
  await log("logged", "showroom.updated", { name: "x" }, 60); // says nothing about it
  await log("logged", "showroom.updated", { isActive: false }, 40);
  await addShowroom("half-logged", true);
  await log("half-logged", "showroom.updated", { isActive: true }, 30);
  await addShowroom("never-logged", true);
  await addShowroom("changed-by-hand", false);
  await log("changed-by-hand", "showroom.added", { isActive: true }, 100);

  await migrateBefore("0022");
  await pool.query("UPDATE showrooms SET is_active = true WHERE id = 'logged'");
  await addShowroom("later", true, 0);
  await migrate(pool);

  expect(await history("logged")).toEqual([
    ...["true admin_log 100", "false admin_log 40", "false recorded 0", "true recorded 0"],
  ]);
  expect(await history("half-logged")).toEqual([
    ...["? unknown 100", "true admin_log 30", "true recorded 0"],
  ]);
  expect(await history("never-logged")).toEqual(["? unknown 100", "true recorded 0"]);
  expect(await history("changed-by-hand")).toEqual(["? unknown 100", "false recorded 0"]);
  expect(await history("later")).toEqual(["true recorded 0"]);
});
