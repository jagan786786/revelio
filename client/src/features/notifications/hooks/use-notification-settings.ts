"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  fairquoteKeys,
  isLiveApi,
  notificationSettingsQuery,
  saveNotificationSettings,
  type NotificationSettings,
} from "@/services/fairquote";

/**
 * Notification settings. With the live API they're kept on the server (which decides what to
 * send); in the demo, the caller's own store (Clerk preferences) is used.
 */
export function useNotificationSettings(demo: {
  settings: NotificationSettings;
  save: (settings: NotificationSettings) => Promise<void>;
}) {
  const live = isLiveApi();
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    ...notificationSettingsQuery(sessionId),
    enabled: live && Boolean(sessionId),
  });
  const save = useMutation({
    mutationFn: saveNotificationSettings,
    onSuccess: (saved) =>
      queryClient.setQueryData(fairquoteKeys.notificationSettings(sessionId), saved),
  });

  if (!live) {
    return {
      live,
      settings: demo.settings,
      loading: false,
      failed: false,
      retry: () => undefined,
      save: demo.save,
    };
  }
  return {
    live,
    settings: query.data ?? null,
    loading: query.isPending,
    failed: query.isError,
    retry: () => void query.refetch(),
    save: async (settings: NotificationSettings) => {
      await save.mutateAsync(settings);
    },
  };
}
