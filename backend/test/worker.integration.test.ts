/** FQ-G06: the background work in a process of its own, next to an API that leaves it alone. */
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import { createIntegrationApp } from "../src/testing/integration-app.js";
import { DELIVERY, JobLog } from "../src/shared/monitoring/job-log.js";
import { PostgresOutboxStore } from "../src/shared/outbox/outbox.js";

const ROOT = join(import.meta.dirname, "..");
const freePort = () =>
  new Promise<number>((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => {
        resolve(port);
      });
    });
  });

async function startWorker(databaseUrl: string) {
  const port = await freePort();
  const worker: ChildProcess = spawn(process.execPath, ["--import", "tsx", "src/worker.ts"], {
    cwd: ROOT,
    env: {
      ...{ PATH: process.env.PATH, NODE_ENV: "test", LOG_LEVEL: "error" },
      ...{ DATABASE_URL: databaseUrl, DATABASE_POOL_MAX: "2", PORT: String(port) },
      ...{ HOST: "127.0.0.1", BACKGROUND_JOBS: "off", METRICS_TOKEN: "a-token-for-the-worker" },
    },
    stdio: ["ignore", "inherit", "inherit"],
  });
  const ended = new Promise<number | null>((resolve) => worker.on("exit", resolve));
  onTestFinished(async () => {
    worker.kill("SIGKILL");
    await ended;
  });
  const ask = (path: string, token = "") =>
    fetch(`http://127.0.0.1:${String(port)}${path}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  await vi.waitFor(
    async () => {
      expect((await ask("/readyz")).status).toBe(200);
    },
    {
      ...{ timeout: 15_000, interval: 100 },
    },
  );
  return { worker, ended, ask };
}

it("the API stores, the worker delivers; stopped, nothing is lost", async () => {
  const api = await createIntegrationApp({ BACKGROUND_JOBS: "off" });
  onTestFinished(api.close);
  const pending = async () =>
    (await api.pool.query("SELECT 1 FROM outbox_events WHERE delivered_at IS NULL")).rowCount;
  /** Any stored event will do: an RTO that is part of another city. */
  const store = async () => {
    await api.pool.query(
      `INSERT INTO outbox_events (kind, payload)
       VALUES ('market.place_renamed', '{"rtoCode":"TG-07"}')`,
    );
    api.outbox.wake(); // as every change does
    await api.outbox.idle();
  };
  await store();
  expect(await pending()).toBe(1);

  const first = await startWorker(api.url);
  await vi.waitFor(
    async () => {
      expect(await pending()).toBe(0);
    },
    { timeout: 10_000 },
  );
  // It serves nobody, and its numbers need the token.
  expect((await first.ask("/v1/variants")).status).toBe(404);
  expect((await first.ask("/metrics")).status).toBe(401);
  const numbers = await (await first.ask("/metrics", "a-token-for-the-worker")).text();
  expect(numbers).toMatch(/fairquote_jobs_total\{.*market\.place_renamed.*\} 1/);
  const { rows } = await api.pool.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM pg_stat_activity WHERE application_name = 'fairquote-worker' AND datname = current_database()",
  );
  expect(rows[0]?.n).toBeLessThanOrEqual(2);

  first.worker.kill("SIGTERM");
  expect(await first.ended).toBe(0);
  await store();
  expect(await pending()).toBe(1);
  expect((await api.call("user-token", "GET", "/v1/variants")).status).toBe(200);

  await startWorker(api.url);
  await vi.waitFor(
    async () => {
      expect(await pending()).toBe(0);
    },
    { timeout: 10_000 },
  );
}, 60_000);

it("a claim that ran out can't write over the next one", async () => {
  const api = await createIntegrationApp({ BACKGROUND_JOBS: "off" });
  onTestFinished(api.close);
  await api.pool.query("INSERT INTO outbox_events (kind, payload) VALUES ('test', '{}')");
  const store = new PostgresOutboxStore(api.pool);
  const row = async () =>
    (
      await api.pool.query<{ attempts: number; last_error: string | null; left: number }>(
        `SELECT attempts, last_error, extract(epoch FROM next_attempt_at - now())::float AS left
           FROM outbox_events`,
      )
    ).rows[0];

  const slow = await store.claimNext();
  await api.pool.query("UPDATE outbox_events SET next_attempt_at = now() - interval '1 second'");
  // Still at it, it says so, and nobody else gets the event.
  if (!slow) throw new Error("nothing claimed");
  await store.keep(slow);
  expect((await row())?.left).toBeGreaterThan(25);
  expect(await store.claimNext()).toBeNull();

  // Silent for too long: the next one has it, and the first can neither hold it nor blame it.
  await api.pool.query("UPDATE outbox_events SET next_attempt_at = now() - interval '1 second'");
  const next = await store.claimNext();
  expect(next?.attempts).toBe(2);
  await store.markFailed(slow, "from the past");
  expect((await row())?.last_error).toBeNull();
  await api.pool.query("UPDATE outbox_events SET next_attempt_at = now() - interval '1 second'");
  await store.keep(slow);
  expect((await row())?.left).toBeLessThan(0);
  // Nor say that it is done: the one who has it now may still fail, and has to be able to try again.
  expect(await store.markDelivered(slow)).toBe(false);
  if (!next) throw new Error("nothing claimed");
  expect(await store.markDelivered(next)).toBe(true);
});

it("notices that nobody does the work, whoever should have", async () => {
  const api = await createIntegrationApp({ BACKGROUND_JOBS: "off" });
  onTestFinished(api.close);
  const log = new JobLog(api.pool);
  expect(await log.late()).toEqual([DELIVERY]); // never seen at all

  const { worker, ended } = await startWorker(api.url);
  await vi.waitFor(
    async () => {
      expect(await log.late()).toEqual([]);
    },
    { timeout: 10_000 },
  );
  await vi.waitFor(
    async () => {
      const { rows } = await api.pool.query(
        "SELECT 1 FROM background_jobs WHERE succeeded_at > now() - interval '1 minute'",
      );
      expect(rows).toHaveLength(6);
    },
    { timeout: 10_000 },
  );
  worker.kill("SIGKILL");
  await ended;
  // As if minutes had passed: delivery is late, the daily work isn't yet.
  await api.pool.query(
    "UPDATE background_jobs SET succeeded_at = succeeded_at - interval '4 minutes'",
  );
  expect(await log.late()).toEqual([DELIVERY]);
}, 60_000);

it("a comparison that is cut short by a shutdown is anybody's to start again at once", async () => {
  const api = await createIntegrationApp();
  onTestFinished(api.close);
  const stop = new AbortController();
  stop.abort();
  await api.pool.query(`UPDATE showroom_offers SET review = 'approved'`);
  await api.pool.query(
    `INSERT INTO offer_reviews (offer_id, reviewed_version, decision, reviewer_id, evidence_ref)
     SELECT id, version, 'approved', 'x', 'a paper' FROM showroom_offers ON CONFLICT DO NOTHING`,
  );
  expect(await api.reconcileMarket(stop.signal)).toBeNull();
  const { rows } = await api.pool.query("SELECT finished_at FROM market_reconciliations");
  expect(rows).toEqual([{ finished_at: null }]);
  const found = await api.reconcileMarket();
  expect(found?.missed).toBeGreaterThan(0);
  expect(await api.reconcileMarket()).toBeNull(); // done for today
});
