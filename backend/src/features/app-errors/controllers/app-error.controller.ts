/** CONTROLLER: POST /v1/app-errors. */
import type { FastifyReply, FastifyRequest } from "fastify";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { appErrorBody } from "../dto/app-error.request.js";

export type CountAppError = () => void;

export class AppErrorController {
  constructor(private readonly count: CountAppError) {}

  report = (request: FastifyRequest, reply: FastifyReply) => {
    const appError = parseOrThrow(appErrorBody, request.body);
    this.count();
    request.log.error({ appError }, "a page broke in someone's browser");
    return reply.code(204).send();
  };
}
