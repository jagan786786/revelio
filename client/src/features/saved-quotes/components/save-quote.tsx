"use client";

import { FolderHeart } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { RequirePermission } from "@/features/account";
import { isLiveApi, type QuoteCheck, type SavedQuote } from "@/services/fairquote";

/** With the form libraries, only for those who open it. */
const SaveQuoteForm = dynamic(() => import("./save-quote-form"), {
  loading: () => <CardSkeleton label="Loading the form…" />,
});

export type SaveQuoteProps = {
  /** The audited quote. */
  check: QuoteCheck;
  /** Saves the next version of this one instead of a new quote. */
  revising?: SavedQuote | undefined;
  onSaved: (saved: SavedQuote) => void;
};

/** "Save this quote": with the name, dates and discounts from the dealer's paper. */
export function SaveQuote(props: SaveQuoteProps) {
  if (!isLiveApi()) return null;
  return (
    <RequirePermission permission="saved-quotes:own">
      <SaveQuoteCard {...props} />
    </RequirePermission>
  );
}

const saveButton = (open: () => void) => (
  <Button onClick={open}>
    <FolderHeart /> Save quote
  </Button>
);

function SaveQuoteCard({ check, revising, onSaved }: SaveQuoteProps) {
  const [started, setStarted] = useState(revising !== undefined);

  return (
    <SectionCard
      id="save-quote"
      icon={FolderHeart}
      title={
        revising ? `Save as version ${String(revising.currentVersion + 1)}` : "Keep this quote"
      }
      description={
        revising
          ? `The versions of “${revising.name}” before this stay as they are.`
          : "Only you can see it. Open it on any device, and compare it with other dealers’ quotes."
      }
    >
      {started ? (
        <SaveQuoteForm check={check} revising={revising} onSaved={onSaved} closed={saveButton} />
      ) : (
        saveButton(() => setStarted(true))
      )}
    </SectionCard>
  );
}
