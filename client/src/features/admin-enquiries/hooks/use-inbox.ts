"use client";

import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";

import { useAdminMutation, usePagedList } from "@/features/admin-shell";
import {
  adminInboxQuery,
  adminKeys,
  isLiveApi,
  setEnquiryStatus,
  type AdminEnquiry,
  type CloseReason,
  type EnquiryStatus,
} from "@/services/fairquote";
import { INBOX_FILTERS, type InboxFilter } from "../lib/labels";

type Move = { id: string; to: EnquiryStatus; reason?: CloseReason };

const toast = (enquiry: AdminEnquiry): string => {
  switch (enquiry.status) {
    case "sent":
      return `Marked as passed to ${enquiry.showroomName}. The buyer has been told.`;
    case "closed":
      return "Enquiry closed. The buyer has been told.";
    case "new":
      return "Enquiry reopened. The buyer has been told.";
  }
};

/** State and handlers for the admin inbox. What is shown (filter, search) lives in the URL. */
export function useInbox() {
  const [{ status: filter, q: search }, setView] = useQueryStates({
    status: parseAsStringLiteral(INBOX_FILTERS).withDefault("new"),
    q: parseAsString.withDefault(""),
  });
  // A search looks everywhere: the person asking doesn't know which list it is in.
  const status = search !== "" || filter === "all" ? null : filter;
  const inbox = usePagedList({
    ...adminInboxQuery({ status, search: search || null, showroomId: null }),
    enabled: isLiveApi(),
  });

  // 409: another admin moved it first. The API's message says so, and the list reloads.
  const move = useAdminMutation(
    ({ id, to, reason }: Move) => setEnquiryStatus(id, to, reason ?? null),
    { success: toast, changes: [adminKeys.enquiries] },
  );

  return {
    filter,
    search,
    setFilter: (next: InboxFilter) => void setView({ status: next, q: null }),
    setSearch: (text: string) => void setView({ q: text.trim() || null }),
    enquiries: inbox.items,
    loading: inbox.loading,
    failed: inbox.failed,
    more: inbox.more,
    moving: move.isPending ? move.variables.id : null,
    markSent: (id: string) => move.mutate({ id, to: "sent" }),
    close: (id: string, reason: CloseReason) => move.mutate({ id, to: "closed", reason }),
    reopen: (id: string) => move.mutate({ id, to: "new" }),
  };
}

export type InboxState = ReturnType<typeof useInbox>;
