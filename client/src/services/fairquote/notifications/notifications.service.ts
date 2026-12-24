import { needsApi } from "../http/request";
import { liveApi } from "../session";
import type { AppNotification, NotificationSettings } from "./notifications.types";

export async function listNotifications(): Promise<{
  notifications: AppNotification[];
  unread: number;
}> {
  return liveApi ? liveApi.listNotifications() : { notifications: [], unread: 0 };
}

export async function markNotificationsRead(ids?: string[]): Promise<void> {
  if (liveApi) await liveApi.markNotificationsRead(ids);
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  if (!liveApi) throw needsApi("load notification settings");
  return liveApi.getNotificationSettings();
}

export async function saveNotificationSettings(
  settings: NotificationSettings,
): Promise<NotificationSettings> {
  if (!liveApi) throw needsApi("save notification settings");
  return liveApi.saveNotificationSettings(settings);
}
