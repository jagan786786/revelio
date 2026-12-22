/**
 * CONTROLLER: the caller's own notifications and preferences. Replies are private.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import { cacheControl } from "../../../shared/http/cache.js";
import { ok } from "../../../shared/http/reply.js";
import { principalOf } from "../../../shared/middleware/auth.js";
import { parseOrThrow } from "../../../shared/validation/parse.js";
import { markReadBody, preferencesBody } from "../dto/notification.request.js";
import type { NotificationService } from "../services/notification.service.js";

export class NotificationController {
  constructor(private readonly service: NotificationService) {}

  /** GET /v1/notifications */
  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const { notifications, unread } = await this.service.list(principalOf(request).userId);
    return ok(reply, { data: notifications, unreadCount: unread }, cacheControl.private);
  };

  /** POST /v1/notifications/read */
  markRead = async (request: FastifyRequest, reply: FastifyReply) => {
    const { ids } = parseOrThrow(markReadBody, request.body ?? {});
    const updated = await this.service.markRead(principalOf(request).userId, ids ?? null);
    return ok(reply, { updated });
  };

  /** GET /v1/me/notification-preferences */
  getPreferences = async (request: FastifyRequest, reply: FastifyReply) => {
    const preferences = await this.service.getPreferences(principalOf(request).userId);
    return ok(reply, preferences, cacheControl.private);
  };

  /** PUT /v1/me/notification-preferences */
  savePreferences = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(preferencesBody, request.body);
    return ok(reply, await this.service.savePreferences(principalOf(request).userId, body));
  };
}
