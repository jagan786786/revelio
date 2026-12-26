/**
 * FEATURE: notifications. In-app messages to a buyer (enquiry updates, new quotes near a car
 * they priced) and what they want to hear about.
 *
 *   routes/ → controllers/ → services/ → repositories/ · dto/ · models/
 */
import { defineFeature } from "../../shared/http/feature.js";
import { NotificationController } from "./controllers/notification.controller.js";
import { notificationRoutes } from "./routes/notification.routes.js";
import type { NotificationService } from "./services/notification.service.js";

export { PostgresNotificationRepository } from "./repositories/notification.pg-repository.js";
export { DealerNews } from "./services/dealer-news.service.js";
export { NotificationService } from "./services/notification.service.js";

export type NotificationDependencies = { notificationService: NotificationService };

export const notificationFeature = defineFeature<NotificationDependencies>({
  name: "notifications",
  register: (app, deps) => {
    notificationRoutes(app, { controller: new NotificationController(deps.notificationService) });
  },
});
