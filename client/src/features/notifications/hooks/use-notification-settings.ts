"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  fairquoteKeys,
  notificationSettingsQuery,
  saveNotificationSettings,
  type NotificationSettings,
} from "@/services/fairquote";

/** What the buyer wants to hear about, kept on the server, which decides what to send. */
export function useNotificationSettings() {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    ...notificationSettingsQuery(sessionId),
    enabled: Boolean(sessionId),
  });
  const save = useMutation({
    mutationFn: saveNotificationSettings,
    onSuccess: (saved) =>
      queryClient.setQueryData(fairquoteKeys.notificationSettings(sessionId), saved),
  });

  return {
    settings: query.data ?? null,
    loading: query.isPending,
    failed: query.isError,
    retry: () => void query.refetch(),
    save: async (settings: NotificationSettings) => {
      await save.mutateAsync(settings);
    },
  };
}
