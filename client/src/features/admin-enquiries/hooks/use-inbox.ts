"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { toast } from "sonner";

import {
  adminInboxQuery,
  fairquoteKeys,
  isLiveApi,
  setEnquiryStatus,
  type EnquiryStatus,
} from "@/services/fairquote";

export const INBOX_FILTERS = ["new", "sent", "closed", "all"] as const;
export type InboxFilter = (typeof INBOX_FILTERS)[number];

/** State and handlers for the admin enquiry inbox. The filter lives in the URL. */
export function useInbox() {
  const live = isLiveApi();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useQueryState(
    "status",
    parseAsStringLiteral(INBOX_FILTERS).withDefault("new"),
  );
  const status: EnquiryStatus | null = filter === "all" ? null : filter;
  const inbox = useInfiniteQuery({ ...adminInboxQuery(status), enabled: live });

  const move = useMutation({
    mutationFn: ({ id, to }: { id: string; to: "sent" | "closed" }) => setEnquiryStatus(id, to),
    onSuccess: (enquiry) => {
      toast.success(
        enquiry.status === "sent"
          ? `Marked as passed to ${enquiry.showroomName}. The buyer has been told.`
          : "Enquiry closed. The buyer has been told.",
      );
    },
    // 409: another admin moved it first. The message says so; the list reloads below.
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: [...fairquoteKeys.all, "admin", "enquiries"] }),
  });

  return {
    live,
    filter,
    setFilter: (next: InboxFilter) => void setFilter(next),
    enquiries: inbox.data?.pages.flatMap((page) => page.enquiries) ?? [],
    loading: live && inbox.isPending,
    // A failed "load more" keeps the pages already on screen.
    failed: inbox.isError && !inbox.data,
    hasMore: inbox.hasNextPage,
    loadingMore: inbox.isFetchingNextPage,
    loadMoreFailed: inbox.isFetchNextPageError,
    loadMore: () => void inbox.fetchNextPage(),
    moving: move.isPending ? move.variables.id : null,
    markSent: (id: string) => move.mutate({ id, to: "sent" }),
    close: (id: string) => move.mutate({ id, to: "closed" }),
  };
}
