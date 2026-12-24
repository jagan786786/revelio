import type { FastifyRequest, FastifyReply } from "fastify";
import type { OverviewService } from "../services/overview.service.js";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";

export class OverviewController {
  constructor(private readonly service: OverviewService) {}
  get = async (_request: FastifyRequest, reply: FastifyReply) =>
    ok(reply, await this.service.get(), cacheControl.private);
}
