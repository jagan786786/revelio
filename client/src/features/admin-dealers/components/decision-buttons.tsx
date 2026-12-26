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

/** Approving is one press; anything against a dealer asks why, because they read it. */
export function DecisionButtons<T extends Choice>({
  name,
  options,
  pending,
  onDecide,
}: {
  name: string;
  options: readonly T[];
  pending: boolean;
  onDecide: (decision: T, reason: string | null) => void;
}) {
  const [asking, setAsking] = useState<T | null>(null);
  if (asking) {
    return (
      <ReasonPrompt
        question={`${name} reads the reason.`}
        confirmLabel={LABEL[asking]}
        pending={pending}
        onConfirm={(reason) => {
          onDecide(asking, reason);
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
          onClick={() => (option === "approved" ? onDecide(option, null) : setAsking(option))}
        >
          {LABEL[option]}
        </Button>
      ))}
    </div>
  );
}
