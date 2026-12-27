"use client";

import { useState } from "react";

import { ReasonPrompt } from "@/components/shared/reason-prompt";
import { Button } from "@/components/ui/button";

const LABEL = {
  approved: "Approve",
  rejected: "Reject",
  suspended: "Suspend",
  ended: "End",
} as const;
export type Choice = keyof typeof LABEL;

/** Approving asks how it was checked, for the log; anything against a dealer why: they read it. */
export function DecisionButtons<T extends Choice>({
  name,
  options,
  pending,
  howToCheck,
  onDecide,
}: {
  name: string;
  options: readonly T[];
  pending: boolean;
  /** How an approver can know: shown in the empty box. */
  howToCheck: string;
  onDecide: (decision: T, reason: string | null, checked: string | null) => void;
}) {
  const [asking, setAsking] = useState<T | null>(null);
  if (asking === "approved") {
    return (
      <ReasonPrompt
        question={`${name} gets buyers’ enquiries, with names and numbers.`}
        label="How did you check it?"
        placeholder={howToCheck}
        minLength={10}
        harmless
        confirmLabel={LABEL.approved}
        pending={pending}
        onConfirm={(checked) => {
          onDecide(asking, null, checked);
          setAsking(null);
        }}
        onCancel={() => setAsking(null)}
      />
    );
  }
  if (asking) {
    return (
      <ReasonPrompt
        question={`${name} reads the reason.`}
        confirmLabel={LABEL[asking]}
        pending={pending}
        onConfirm={(reason) => {
          onDecide(asking, reason, null);
          setAsking(null);
        }}
        onCancel={() => setAsking(null)}
      />
    );
  }
  return (
    <div className="flex gap-2 empty:hidden">
      {options.map((option) => (
        <Button
          key={option}
          size="sm"
          variant={option === "approved" ? "default" : "outline"}
          disabled={pending}
          aria-label={`${LABEL[option]} ${name}`}
          onClick={() => setAsking(option)}
        >
          {LABEL[option]}
        </Button>
      ))}
    </div>
  );
}
