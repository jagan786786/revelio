/**
 * CONTROLLER: liveness and readiness probes for the orchestrator.
 */
import type { FastifyRequest } from "fastify";
import { httpErrors } from "../../../shared/errors/http-errors.js";

export class HealthController {
  /** @param checkDatabase resolves when the database answers. */
  constructor(
    private readonly checkDatabase: () => Promise<void>,
    private readonly isWorking: () => boolean = () => true,
  ) {}

  /** GET /healthz: the process is up. */
  live = () => ({ status: "ok" });

  /** GET /readyz: the process can serve traffic (the database answers, and a worker works). */
  ready = async (request: FastifyRequest) => {
    try {
      await this.checkDatabase();
    } catch (error) {
      request.log.warn({ err: error }, "readiness check failed");
      throw httpErrors.serviceUnavailable("not_ready", "The database is unreachable.");
    }
    if (this.isWorking()) return { status: "ready" };
    throw httpErrors.serviceUnavailable("not_working", "The background work has stopped.");
  };
}
