import { liveApi } from "../session";
import type { AppNotification, NotificationSettings } from "./notifications.types";

export async function listNotifications(): Promise<{
  notifications: AppNotification[];
  unread: number;
}> {
  return liveApi.listNotifications();
}

export async function markNotificationsRead(ids?: string[]): Promise<void> {
  await liveApi.markNotificationsRead(ids);
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  return liveApi.getNotificationSettings();
}

export async function saveNotificationSettings(
  settings: NotificationSettings,
): Promise<NotificationSettings> {
  return liveApi.saveNotificationSettings(settings);
}
