/**
 * CONTROLLER: liveness and readiness probes for the orchestrator.
 */
import type { FastifyRequest } from "fastify";
import { httpErrors } from "../../../shared/errors/http-errors.js";

export class HealthController {
  /** @param checkDatabase resolves when the database answers. */
  constructor(private readonly checkDatabase: () => Promise<void>) {}

  /** GET /healthz: the process is up. */
  live = () => ({ status: "ok" });

  /** GET /readyz: the process can serve traffic (the database answers). */
  ready = async (request: FastifyRequest) => {
    try {
      await this.checkDatabase();
      return { status: "ready" };
    } catch (error) {
      request.log.warn({ err: error }, "readiness check failed");
      throw httpErrors.serviceUnavailable("not_ready", "The database is unreachable.");
    }
  };
}
