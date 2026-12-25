import { GitCompareArrows } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { SavedQuote } from "@/services/fairquote";

type NewerVersionNoticeProps = {
  newer: SavedQuote;
  onKeepMine: () => void;
  onOpenNewer: () => void;
};

/** Somebody (they, on another device) saved this quote while it was being changed here. */
export function NewerVersionNotice({ newer, onKeepMine, onOpenNewer }: NewerVersionNoticeProps) {
  const version = `version ${String(newer.currentVersion)}`;
  return (
    <div
      role="alert"
      className="mb-6 rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm"
    >
      <p className="flex items-center gap-2 font-bold">
        <GitCompareArrows className="size-4 shrink-0" aria-hidden />“{newer.name}” was changed
        somewhere else
      </p>
      <p className="mt-1">
        There is a {version} now. Nothing you typed here is lost. Keep yours and it is saved as the
        version after it; {version} stays too.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={onKeepMine}>
          Keep mine
        </Button>
        <Button size="sm" variant="outline" onClick={onOpenNewer}>
          Drop mine and open {version}
        </Button>
      </div>
    </div>
  );
}
