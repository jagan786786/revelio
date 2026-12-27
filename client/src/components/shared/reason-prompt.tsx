"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ReasonPromptProps = {
  /** What will happen, in one sentence. */
  question: string;
  confirmLabel: string;
  /** Of the text box, when it isn't a reason that is asked for. */
  label?: string;
  placeholder?: string;
  minLength?: number;
  /** Undone easily, or a good thing. */
  harmless?: boolean;
  pending: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
};

/** Asks why before a change that others will wonder about later. */
export function ReasonPrompt({
  question,
  confirmLabel,
  label = "Reason",
  placeholder,
  minLength = 3,
  harmless = false,
  pending,
  onConfirm,
  onCancel,
}: ReasonPromptProps) {
  const [reason, setReason] = useState("");
  const inputId = useId();
  const ready = reason.trim().length >= minLength;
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
          {label}
        </label>
        <Input
          id={inputId}
          value={reason}
          maxLength={300}
          placeholder={placeholder}
          autoFocus
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      <div className="flex gap-2">
        <Button
          type="submit"
          size="sm"
          variant={harmless ? "default" : "destructive"}
          disabled={!ready || pending}
        >
          {pending ? "Saving…" : confirmLabel}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
