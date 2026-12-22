/**
 * ROUTES (all notifications:own, the caller's own only):
 *   GET  /v1/notifications                   my notifications, newest first, + unread count
 *   POST /v1/notifications/read              mark some (or all) read
 *   GET  /v1/me/notification-preferences     what I want to hear about
 *   PUT  /v1/me/notification-preferences     change it
 */
import type { FastifyInstance } from "fastify";
import type { NotificationController } from "../controllers/notification.controller.js";

const OWN = { access: { permission: "notifications:own" } } as const;
const WRITE = { ...OWN, rateLimit: { max: 60, timeWindow: "1 minute" } } as const;

export function notificationRoutes(
  app: FastifyInstance,
  options: { controller: NotificationController },
): void {
  const { controller } = options;
  app.get("/v1/notifications", { config: OWN }, controller.list);
  app.post("/v1/notifications/read", { config: WRITE }, controller.markRead);
  app.get("/v1/me/notification-preferences", { config: OWN }, controller.getPreferences);
  app.put("/v1/me/notification-preferences", { config: WRITE }, controller.savePreferences);
}
