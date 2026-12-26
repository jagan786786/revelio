import { Pool } from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import {
  PostgresTestDriveRepository,
  blankOldTestDrives,
} from "../../../../src/features/test-drives/index.js";
import { approvedDealer, joinBranch, postOnce } from "../../../../src/testing/dealer-setup.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
let branch: string;
let car: string;
let agent: string;
const at = (day: number, time: string) => `${inDays(day)}T${time}:00+05:30`;
beforeAll(async () => {
  api = await createIntegrationApp();
  const made = await approvedDealer(api, "editor-token", ["deccan-auto"]);
  [branch = ""] = made.branches;
  agent = await joinBranch(api, "editor-token", branch, { token: "support-token", role: "agent" });
  const added = await api.call<{ id: string }>("editor-token", "POST", `${path()}/demo-cars`, {
    ...{ variantId: "thar-lx-4wd-at", label: "Red Thar" },
  });
  car = added.body.id;
  return api.close;
});
const path = () => `/v1/dealer/branches/${branch}`;
const addSlots = (startsAt: string[]) =>
  api.call("editor-token", "POST", `${path()}/slots`, { demoCarId: car, startsAt, minutes: 45 });
type Slot = { id: string; startsAt: string };
const openSlots = async () =>
  (
    await api.call<{ data: { slots: Slot[] }[] }>(
      "user-token",
      "GET",
      "/v1/test-drive-slots?variantId=thar-lx-4wd-at&pincode=500084",
    )
  ).body.data[0]?.slots ?? [];
type Booking = { id: string; version: number; status: string; slotId: string; code: string };
const contact = { buyerName: "Asha Rao", phone: "9849012345", consent: true };
const book = (token: string, slotId: string, key?: string) =>
  postOnce<Booking>(api, token, "/v1/test-drives", { slotId, ...contact }, key);
const change = (token: string, id: string, body: object) =>
  api.call<Booking>(token, "PATCH", `/v1/test-drives/${id}`, body);

describe("a branch's times", () => {
  it("never overlap for one car, and are all added or none", async () => {
    expect((await addSlots([at(1, "10:00"), at(1, "11:00"), at(1, "12:00")])).body).toEqual({
      added: 3,
    });
    expect(await addSlots([at(2, "10:00"), at(1, "11:30")])).toMatchObject({
      status: 409,
      body: { code: "slot_overlap" },
    });
    expect((await addSlots([at(-1, "10:00")])).status).toBe(422);
    const slots = await openSlots();
    expect(slots.map((s) => new Date(s.startsAt).getTime())).toEqual(
      ["10:00", "11:00", "12:00"].map((time) => Date.parse(at(1, time))),
    );
  });
});

describe("booking", () => {
  it("two buyers at once, through separate pools: one gets it, and a released time can be had again", async () => {
    const slot = (await openSlots())[0]?.id ?? "";
    const pools = [1, 2].map(() => new Pool({ connectionString: api.url, max: 2 }));
    const results = await Promise.allSettled(
      pools.map((pool, n) =>
        new PostgresTestDriveRepository(pool).book(
          `user_race_${String(n)}`,
          "race-key-1",
          "hash",
          { slotId: slot, buyerName: "Racer", phone: "+919849012345" },
          () => undefined,
        ),
      ),
    );
    await Promise.all(pools.map((pool) => pool.end()));
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const lost = results.find((r) => r.status === "rejected");
    expect(lost?.reason).toMatchObject({ code: "slot_taken", status: 409 });
    expect((await book("user-token", slot)).body.code).toBe("slot_taken");

    const winner = results.findIndex((r) => r.status === "fulfilled");
    const { rows } = await api.pool.query<{ id: string }>(
      "SELECT id FROM test_drives WHERE slot_id = $1",
      [slot],
    );
    await new PostgresTestDriveRepository(api.pool).cancel(
      ...([`user_race_${String(winner)}`, rows[0]?.id ?? "", 1, () => undefined] as const),
    );
    expect((await book("user-token", slot)).status).toBe(201);
  });

  it("a retry books once; moving to a taken time keeps the old one", async () => {
    const [second, third] = await openSlots();
    const mine = await book("user-token", second?.id ?? "", "booking-key-1");
    expect(mine.status).toBe(201);
    const again = await book("user-token", second?.id ?? "", "booking-key-1");
    expect(again).toMatchObject({ status: 200, body: { id: mine.body.id } });
    expect((await book("other-token", third?.id ?? "")).status).toBe(201);

    const { id } = mine.body;
    const move = { action: "reschedule", version: 1, slotId: third?.id };
    expect(await change("user-token", id, move)).toMatchObject({
      status: 409,
      body: { code: "slot_taken" },
    });
    const list = await api.call<{ data: Booking[] }>("user-token", "GET", "/v1/test-drives");
    expect(list.body.data.find((b) => b.id === id)).toMatchObject({
      ...{ slotId: second?.id, version: 1, status: "confirmed" },
    });

    await addSlots([at(3, "15:00")]);
    const free = (await openSlots())[0]?.id;
    // Asked by booking, so it doesn't matter where the buyer is looking now.
    const others = `/v1/test-drives/${id}/slots`;
    const offered = await api.call<{ data: Slot[] }>("user-token", "GET", others);
    expect(offered.body.data.map((slot) => slot.id)).toEqual([free]);
    expect((await api.call("other-token", "GET", others)).status).toBe(404);
    const moved = await change("user-token", id, { ...move, slotId: free });
    expect(moved.body).toMatchObject({ slotId: free, version: 2 });
    expect((await change("other-token", id, { action: "cancel", version: 2 })).status).toBe(404);
    expect((await change("user-token", id, { action: "cancel", version: 1 })).status).toBe(409);
  });
});

describe("the branch's calendar", () => {
  it("shows an agent only their own, the number on request, and the buyer hears why it is off", async () => {
    type Entry = { booking: { id: string; version: number } | null };
    const calendar = async (token: string) =>
      (
        await api.call<{ data: Entry[] }>(
          ...([token, "GET"] as const),
          `${path()}/appointments?from=${inDays(0)}&to=${inDays(7)}`,
        )
      ).body.data;
    expect(await calendar("support-token")).toEqual([]);
    const all = await calendar("editor-token");
    expect(JSON.stringify(all)).not.toContain("9849012345");
    const booking = all.find((entry) => entry.booking)?.booking;
    const one = `/v1/dealer/test-drives/${booking?.id ?? ""}`;
    expect((await api.call("support-token", "POST", `${one}/contact`)).status).toBe(404);
    await api.call("editor-token", "PUT", `${one}/assignee`, { membershipId: agent });
    expect(await calendar("support-token")).toHaveLength(1);
    expect((await api.call("support-token", "POST", `${one}/contact`)).status).toBe(200);

    const done = { action: "done", version: booking?.version };
    expect((await api.call("support-token", "PATCH", one, done)).status).toBe(409); // not yet
    const off = { action: "cancel", version: booking?.version, reason: "The car is in repair" };
    expect((await api.call("support-token", "PATCH", one, off)).status).toBe(204);
    await api.outbox.idle();
    const told = await api.call("user-token", "GET", "/v1/notifications");
    expect(JSON.stringify(told.body)).toContain("The car is in repair");
  });

  it("a car with a booking can't be withdrawn", async () => {
    const withdraw = () => api.call("editor-token", "DELETE", `${path()}/demo-cars/${car}`);
    expect((await withdraw()).body).toMatchObject({ code: "slot_booked" });
    await api.pool.query("UPDATE test_drives SET status = 'cancelled', cancelled_by = 'buyer'");
    expect((await withdraw()).status).toBe(204);
    expect(await openSlots()).toEqual([]);
  });

  it("forgets who it was after the time the owner decided", async () => {
    await api.pool.query(
      "UPDATE test_drive_slots SET starts_at = now() - interval '40 days', ends_at = now() - interval '39 days' WHERE id = (SELECT slot_id FROM test_drives LIMIT 1)",
    );
    expect(await blankOldTestDrives(api.pool, 30)).toBeGreaterThan(0);
    expect(await blankOldTestDrives(api.pool, 30)).toBe(0);
  });
});

it("closing an account cancels what is ahead, and the other side hears of it", async () => {
  const again = await api.call<{ id: string }>("editor-token", "POST", `${path()}/demo-cars`, {
    ...{ variantId: "thar-lx-4wd-at", label: "Blue Thar" },
  });
  car = again.body.id;
  await addSlots([at(5, "10:00"), at(5, "11:00")]);
  const [first, second] = await openSlots();
  const gone = (await book("other-token", first?.id ?? "")).body.id;
  const kept = (await book("user-token", second?.id ?? "")).body.id;
  await api.outbox.idle();

  expect((await api.call("other-token", "DELETE", "/v1/me")).status).toBe(200);
  await api.outbox.idle();
  const rowOf = async (id: string) =>
    (
      await api.pool.query(
        "SELECT status, cancelled_by, buyer_name FROM test_drives WHERE id = $1",
        [id],
      )
    ).rows[0] as object;
  expect(await rowOf(gone)).toEqual({
    ...{ status: "cancelled", cancelled_by: "buyer", buyer_name: null },
  });
  expect((await openSlots()).map((slot) => slot.id)).toEqual([first?.id]);
  const branchHeard = JSON.stringify(
    (await api.call("editor-token", "GET", "/v1/notifications")).body,
  );
  expect(branchHeard).toContain("A buyer cancelled their test drive");
  expect(branchHeard).not.toContain("Asha");

  // And the other way round: the dealer leaves.
  expect((await api.call("editor-token", "DELETE", "/v1/me")).status).toBe(200);
  await api.outbox.idle();
  expect(await rowOf(kept)).toMatchObject({ status: "cancelled", cancelled_by: "branch" });
  const buyerHeard = await api.call("user-token", "GET", "/v1/notifications");
  expect(JSON.stringify(buyerHeard.body)).toContain("This dealer left FairQuote");
});

it("every message about it was delivered", async () => {
  await api.outbox.idle();
  const { rows } = await api.pool.query(
    "SELECT kind, last_error FROM outbox_events WHERE delivered_at IS NULL OR last_error IS NOT NULL",
  );
  expect(rows).toEqual([]);
});
