"use client";

import { useId } from "react";

import { Button } from "@/components/ui/button";
import { formatMoment } from "@/lib/dates";
import { useEnquiryDetail } from "../hooks/use-enquiry-detail";
import { eventText } from "../lib/labels";

/** Notes and history of one enquiry, read when it is opened. */
export function EnquiryDetail({ id }: { id: string }) {
  const { entries, loading, failed, draft, setDraft, adding, addNote } = useEnquiryDetail(id);
  const inputId = useId();
  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (failed) return <p className="text-sm text-destructive">The notes didn’t load.</p>;
  return (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-3 text-sm">
      {entries.length === 0 ? (
        <p className="text-muted-foreground">No notes yet.</p>
      ) : (
        <ol className="space-y-2">
          {entries.map((entry) => (
            <li key={`${entry.kind}-${String(entry.id)}`}>
              <span className="text-xs text-muted-foreground">{formatMoment(entry.at)}</span>
              <p className={entry.kind === "event" ? "font-medium" : "whitespace-pre-wrap"}>
                {entry.kind === "event" ? eventText(entry.action, entry.details) : entry.body}
              </p>
            </li>
          ))}
        </ol>
      )}
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim() !== "") addNote();
        }}
      >
        <label htmlFor={inputId} className="font-medium">
          Add a note
        </label>
        <textarea
          id={inputId}
          value={draft}
          rows={2}
          maxLength={1000}
          onChange={(event) => setDraft(event.target.value)}
          className="w-full rounded-md border border-input bg-card px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
        />
        <p className="text-xs text-muted-foreground">
          Notes are part of the buyer’s data: they get them if they ask for a copy.
        </p>
        <Button type="submit" size="sm" variant="outline" disabled={adding || draft.trim() === ""}>
          {adding ? "Saving…" : "Save note"}
        </Button>
      </form>
    </div>
  );
}
