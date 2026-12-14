/**
 * PLUGIN: turns every thrown error, and every unknown URL, into one problem+json reply.
 * Controllers and services just throw; nothing else writes error responses.
 */
import type { FastifyInstance } from "fastify";
import { ProblemError, sendProblem } from "../errors/problem.js";

export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => sendProblem(error, request, reply));
  app.setNotFoundHandler(
    { preHandler: app.rateLimit() }, // stop path scanning from being free
    (request, reply) =>
      sendProblem(new ProblemError(404, "route_not_found", "No such endpoint."), request, reply),
  );
}
