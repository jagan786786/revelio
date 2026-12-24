import type { ApiRequest } from "../http/request";
import type { AppNotification, NotificationSettings } from "./notifications.types";

export function createNotificationsApi(request: ApiRequest) {
  return {
    async listNotifications(): Promise<{ notifications: AppNotification[]; unread: number }> {
      const body = await request<{ data: AppNotification[]; unreadCount: number }>(
        "/v1/notifications",
      );
      return { notifications: body.data, unread: body.unreadCount };
    },

    /** These ids, or all when omitted. */
    async markNotificationsRead(ids?: string[]): Promise<void> {
      await request("/v1/notifications/read", ids ? { ids } : {});
    },

    getNotificationSettings(): Promise<NotificationSettings> {
      return request<NotificationSettings>("/v1/me/notification-preferences");
    },

    saveNotificationSettings(settings: NotificationSettings): Promise<NotificationSettings> {
      return request<NotificationSettings>("/v1/me/notification-preferences", settings, {
        method: "PUT",
      });
    },
  };
}
