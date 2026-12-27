/** A dealer closing their account while a buyer moves a booking there: two processes, two pools. */
import { Pool, type PoolClient } from "pg";
import { expect, it, onTestFinished } from "vitest";
import { PostgresPersonalDataStore } from "../../../../src/features/account/index.js";
import {
  PostgresTestDriveRepository,
  cancelTestDrivesOfClosedAccount,
} from "../../../../src/features/test-drives/index.js";
import { approvedDealer, postOnce } from "../../../../src/testing/dealer-setup.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

/** A dealer with two bookings by two buyers, and a third time that is free. */
async function dealerWithBookings() {
  const api = await createIntegrationApp();
  onTestFinished(api.close);
  const { branches } = await approvedDealer(api, "editor-token", ["deccan-auto"]);
  const path = `/v1/dealer/branches/${branches[0] ?? ""}`;
  const car = await api.call<{ id: string }>("editor-token", "POST", `${path}/demo-cars`, {
    ...{ variantId: "thar-lx-4wd-at", label: "Red Thar" },
  });
  const startsAt = ["10:00", "11:00", "12:00"].map((time) => `${inDays(2)}T${time}:00+05:30`);
  const times = { demoCarId: car.body.id, startsAt, minutes: 45 };
  await api.call("editor-token", "POST", `${path}/slots`, times);
  const slots = await api.pool.query<{ id: string }>(
    "SELECT id FROM test_drive_slots ORDER BY starts_at",
  );
  const [first, second, free = ""] = slots.rows.map((row) => row.id);
  const contact = { buyerName: "Asha Rao", phone: "9849012345", consent: true };
  await postOnce(api, "user-token", "/v1/test-drives", { slotId: first, ...contact });
  await postOnce(api, "other-token", "/v1/test-drives", { slotId: second, ...contact });
  const bookings = await api.pool.query<{ id: string; buyer: string }>(
    "SELECT id, user_id AS buyer FROM test_drives ORDER BY id",
  );
  const [earlier, moving] = bookings.rows;
  const dealers = await api.pool.query<{ user_id: string }>("SELECT user_id FROM dealers");
  if (!earlier || !moving || !dealers.rows[0]) throw new Error("the setup failed");
  return { api, free, earlier, moving, dealer: dealers.rows[0].user_id };
}

const SQL_HOLD_SLOT = "SELECT 1 FROM test_drive_slots WHERE id = $1 FOR UPDATE";
const SQL_HOLD_BOOKING = "SELECT 1 FROM test_drives WHERE id = $1 FOR UPDATE";

// So that the app's own messages, which may wait for the same row, aren't counted.
const NAME = "closing-test";

// Somebody else holds a row for a moment, so that the first one stops halfway, with what it has.
it.each(["the buyer", "the dealer"] as const)(
  "a dealer leaves while a buyer moves their booking, %s first: no deadlock, and it is cancelled",
  async (first) => {
    const { api, free, earlier, moving, dealer } = await dealerWithBookings();
    // However this ends, or closing the database would wait for whoever still holds a row.
    onTestFinished(async () => {
      if (!released) other.release(true);
      await Promise.all(pools.filter((pool) => !pool.ended).map((pool) => pool.end()));
    });
    let released = false;
    const other: PoolClient = await api.pool.connect();
    const pools = [1, 2].map(
      () => new Pool({ connectionString: api.url, max: 1, application_name: NAME }),
    );
    const [buyersPool, dealersPool] = pools as [Pool, Pool];
    const waiting = async (count: number) => {
      const sql = `SELECT 1 FROM pg_stat_activity
                    WHERE datname = current_database() AND wait_event_type = 'Lock'
                      AND application_name = $1`;
      await expect.poll(async () => (await api.pool.query(sql, [NAME])).rowCount).toBe(count);
    };
    const move = () =>
      new PostgresTestDriveRepository(buyersPool)
        .reschedule(moving.buyer, moving.id, { slotId: free }, ({ status }, { bookable }) => {
          if (status !== "confirmed" || !bookable) throw new Error("too late");
        })
        .catch((error: unknown) => (error as Error).message);
    const leave = () =>
      new PostgresPersonalDataStore(dealersPool, cancelTestDrivesOfClosedAccount).softDelete(
        dealer,
      );

    await other.query("BEGIN");
    if (first === "the buyer") await other.query(SQL_HOLD_SLOT, [free]);
    else await other.query(SQL_HOLD_BOOKING, [earlier.id]);
    const order = first === "the buyer" ? [move, leave] : [leave, move];
    const running: Promise<unknown>[] = [];
    for (const start of order) {
      running.push(start());
      await waiting(running.length);
    }
    await other.query("COMMIT");
    other.release();
    released = true;
    const results = await Promise.all(running);

    const moved = results[order.indexOf(move)];
    // Moved, and then cancelled with the rest; or the dealer was gone already.
    if (first === "the buyer") expect(moved).toBe("moved");
    else expect(moved).toBe("too late");
    const after = await api.pool.query<{ status: string; by: string }>(
      "SELECT status, cancelled_by AS by FROM test_drives",
    );
    const cancelled = { status: "cancelled", by: "branch" };
    expect(after.rows).toEqual([cancelled, cancelled]);

    // A retry would hide one, so ask Postgres. A connection reports its count when it ends.
    await Promise.all(pools.map((pool) => pool.end()));
    await new Promise((resolve) => setTimeout(resolve, 200));
    const count = await api.pool.query<{ deadlocks: number }>(
      "SELECT deadlocks::int FROM pg_stat_database WHERE datname = current_database()",
    );
    expect(count.rows[0]?.deadlocks).toBe(0);
  },
);

it("a live dealer always has their details; only closing the account empties them", async () => {
  const { api } = await dealerWithBookings();
  const refused = { constraint: "dealers_live_has_details" };
  const noName = api.pool.query("UPDATE dealers SET business_name = NULL");
  await expect(noName).rejects.toMatchObject(refused);
  const noTaxNumber = api.pool.query("UPDATE dealers SET gstin = NULL");
  await expect(noTaxNumber).rejects.toMatchObject(refused);
  expect((await api.call("editor-token", "DELETE", "/v1/me")).status).toBe(200);
});
