import { fairquoteKeys } from "../query-keys";
import { getNotificationSettings, listNotifications } from "./notifications.service";
import { queryOptions } from "@tanstack/react-query";

/** Re-checked every minute while the app is open, so the bell picks up new ones. */
export const notificationsQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.notifications(sessionId),
    queryFn: listNotifications,
    refetchInterval: 60_000,
  });

export const notificationSettingsQuery = (sessionId: string | null | undefined) =>
  queryOptions({
    queryKey: fairquoteKeys.notificationSettings(sessionId),
    queryFn: getNotificationSettings,
  });
