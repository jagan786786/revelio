/**
 * CONTROLLER: liveness and readiness probes for the orchestrator.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { ProblemError, sendProblem } from "../../shared/errors/problem.js";

export class HealthController {
  /** @param checkDatabase resolves when the database answers. */
  constructor(private readonly checkDatabase: () => Promise<void>) {}

  /** The process is up. */
  live = () => ({ status: "ok" });

  /** The process can serve traffic: the database answers. */
  ready = async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await this.checkDatabase();
      return { status: "ready" };
    } catch (error) {
      request.log.warn({ err: error }, "readiness check failed");
      return sendProblem(
        new ProblemError(503, "not_ready", "The database is unreachable."),
        request,
        reply,
      );
    }
  };
}
