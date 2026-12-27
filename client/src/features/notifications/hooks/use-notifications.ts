"use client";

import { useAuth } from "@clerk/nextjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { fairquoteKeys, markNotificationsRead, notificationsQuery } from "@/services/fairquote";

/** The signed-in buyer's notifications (only theirs: the API scopes them to the token). */
export function useNotifications() {
  const { sessionId } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({ ...notificationsQuery(sessionId), enabled: Boolean(sessionId) });
  const markRead = useMutation({
    mutationFn: (ids?: string[]) => markNotificationsRead(ids),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: fairquoteKeys.notifications(sessionId) }),
  });

  return {
    notifications: query.data?.notifications ?? [],
    unread: query.data?.unread ?? 0,
    loading: query.isPending,
    failed: query.isError,
    retry: () => void query.refetch(),
    markRead: (ids?: string[]) => markRead.mutate(ids),
  };
}
