"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ReasonPromptProps = {
  /** What will happen, in one sentence. */
  question: string;
  confirmLabel: string;
  pending: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
};

/** Asks why before a change that others will wonder about later. */
export function ReasonPrompt({
  question,
  confirmLabel,
  pending,
  onConfirm,
  onCancel,
}: ReasonPromptProps) {
  const [reason, setReason] = useState("");
  const inputId = useId();
  const ready = reason.trim().length >= 3;
  return (
    <form
      className="space-y-3 rounded-lg border bg-muted/30 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onConfirm(reason.trim());
      }}
    >
      <p className="text-sm">{question}</p>
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="text-sm font-medium">
          Reason
        </label>
        <Input
          id={inputId}
          value={reason}
          maxLength={300}
          autoFocus
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="destructive" disabled={!ready || pending}>
          {pending ? "Saving…" : confirmLabel}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
