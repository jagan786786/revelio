import type { FastifyInstance } from "fastify";
import type { Metrics } from "./metrics.js";
import { REQUEST_SECONDS, REQUESTS } from "./names.js";

/** Counts and times every request by route pattern ("/v1/showrooms/:showroomId"). */
export function watchRequests(app: FastifyInstance, metrics: Metrics): void {
  app.addHook("onResponse", (request, reply, done) => {
    const route = request.routeOptions.url ?? "unknown";
    // Probes and scrapes are constant and instant: they would hide a slow page.
    if (!["/healthz", "/readyz", "/metrics"].includes(route)) {
      const labels = { method: request.method, route };
      const status = `${String(Math.floor(reply.statusCode / 100))}xx`;
      metrics.count(REQUESTS, "Requests answered", { ...labels, status });
      metrics.observe(REQUEST_SECONDS, "Time to answer", reply.elapsedTime / 1_000, labels);
    }
    done();
  });
}
