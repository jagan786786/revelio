import type { FastifyRequest, FastifyReply } from "fastify";
import type { ActivityService } from "../services/activity.service.js";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { activityQuery } from "../dto/activity.request.js";

export class ActivityController {
  constructor(private readonly service: ActivityService) {}
  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(activityQuery, request.query);
    const page = await this.service.list(
      { entity: query.entity ?? null, entityId: query.entityId ?? null },
      query.after ?? null,
    );
    return ok(reply, { data: page.items, nextAfter: page.nextAfter }, cacheControl.private);
  };
}
