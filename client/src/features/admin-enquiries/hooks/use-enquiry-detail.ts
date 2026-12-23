"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { useAdminMutation } from "@/features/admin-shell";
import { adminKeys, adminTools, enquiryDetailQuery } from "@/services/fairquote";

/** One enquiry's notes and history, and adding a note. */
export function useEnquiryDetail(id: string) {
  const detail = useQuery(enquiryDetailQuery(id));
  const [draft, setDraft] = useState("");
  const add = useAdminMutation((body: string) => adminTools().addEnquiryNote(id, body), {
    success: () => "Note added",
    changes: [adminKeys.enquiries],
    onSuccess: () => setDraft(""),
  });
  // One timeline: what people wrote and what happened, in order.
  const entries = [
    ...(detail.data?.notes ?? []).map((note) => ({ ...note, kind: "note" as const })),
    ...(detail.data?.events ?? []).map((event) => ({ ...event, kind: "event" as const })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return {
    entries,
    loading: detail.isPending,
    failed: detail.isError,
    draft,
    setDraft,
    adding: add.isPending,
    addNote: () => add.mutate(draft.trim()),
  };
}
