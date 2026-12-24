import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

const TOKEN = "a-monitoring-token-of-32-characters";
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp({ METRICS_TOKEN: TOKEN, DATABASE_POOL_MAX: "2" });
  return api.close;
});
const read = async (token: string) => {
  const headers = { authorization: `Bearer ${token}` };
  return api.app.inject({ url: "/metrics", headers });
};
const value = (text: string, series: string) =>
  Number(
    text
      .split("\n")
      .find((line) => line.startsWith(`${series} `))
      ?.split(" ")
      .at(-1),
  );

describe("GET /metrics", () => {
  it("needs its token, and a signed-in admin isn't enough", async () => {
    expect((await api.app.inject({ url: "/metrics" })).statusCode).toBe(401);
    expect((await read("admin-token")).statusCode).toBe(401);
  });

  it("counts requests by route, never by id", async () => {
    await api.call("", "GET", "/v1/showrooms/deccan-auto");
    await api.call("", "GET", "/v1/showrooms/no-such-showroom");
    const { body } = await read(TOKEN);
    const labels = 'method="GET",route="/v1/showrooms/:showroomId"';
    expect(value(body, `fairquote_http_requests_total{${labels},status="2xx"}`)).toBe(1);
    expect(value(body, `fairquote_http_requests_total{${labels},status="4xx"}`)).toBe(1);
    expect(body).not.toContain("deccan-auto");
  });

  it("shows how long requests wait for a database connection", async () => {
    // Four at once on two connections: someone has to wait for a slow one.
    const before = value((await read(TOKEN)).body, "fairquote_db_pool_wait_seconds_sum");
    const { Database } = await import("../../../../src/shared/database/database.js");
    const { pool } = Database.instance();
    await Promise.all([1, 2, 3, 4].map(() => pool.query("SELECT pg_sleep(0.2)")));
    const after = value((await read(TOKEN)).body, "fairquote_db_pool_wait_seconds_sum");
    expect(after - before).toBeGreaterThan(0.35); // two waited 0.2 s each
  });

  it("shows given-up jobs and how late the oldest notification is", async () => {
    await api.pool.query(
      `INSERT INTO outbox_events (kind, payload, attempts, due_at)
       VALUES ('quote.published', '{}', 20, now()), ('quote.published', '{}', 0, now() - interval '90 seconds')`,
    );
    const { body } = await read(TOKEN);
    expect(value(body, "fairquote_db_up")).toBe(1);
    expect(value(body, "fairquote_jobs_failed")).toBe(1);
    expect(value(body, "fairquote_oldest_pending_notification_seconds")).toBeGreaterThan(89);
  });
});
