/**
 * CONTROLLER: GET /metrics for a monitoring system. Off (404) until METRICS_TOKEN is set; then
 * it needs that token, since route names and error counts are nobody else's business.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import type { JobStats } from "../../../shared/monitoring/alert-monitor.js";
import type { Metrics } from "../../../shared/monitoring/metrics.js";

export type MetricsSource = {
  token: string | null;
  metrics: Metrics;
  jobs: () => Promise<JobStats>;
  /** The database pool right now. */
  pool: () => { total: number; idle: number; waiting: number };
};

const digest = (text: string) => createHash("sha256").update(text).digest();

export class MetricsController {
  constructor(private readonly source: MetricsSource) {}

  read = async (request: FastifyRequest, reply: FastifyReply) => {
    const { token, metrics, jobs, pool } = this.source;
    if (token === null) throw httpErrors.notFound();
    const given = request.headers.authorization ?? "";
    if (!timingSafeEqual(digest(given), digest(`Bearer ${token}`))) throw httpErrors.unauthorized();

    const { total, idle, waiting } = pool();
    const gauges = [
      { name: "fairquote_db_pool_connections", help: "Open connections", value: total },
      { name: "fairquote_db_pool_idle", help: "Open and unused", value: idle },
      { name: "fairquote_db_pool_waiting", help: "Requests waiting for one", value: waiting },
    ];
    // The rest is still worth reading while the database is down.
    const stats = await jobs().catch(() => null);
    gauges.push({ name: "fairquote_db_up", help: "1 if it answers", value: stats ? 1 : 0 });
    if (stats) {
      const late = stats.oldestDueAt ? (Date.now() - stats.oldestDueAt.getTime()) / 1_000 : 0;
      gauges.push(
        { name: "fairquote_jobs_failed", help: "Given up on", value: stats.failed },
        {
          name: "fairquote_oldest_pending_notification_seconds",
          help: "How late the oldest undelivered one is",
          value: Math.max(0, late),
        },
      );
    }
    return reply
      .header("cache-control", "no-store")
      .type("text/plain; version=0.0.4; charset=utf-8")
      .send(metrics.render(gauges));
  };
}
