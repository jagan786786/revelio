"use client";

import { MapPinOff, RefreshCw } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { PricedStates } from "@/features/place";
import { isNotCovered } from "@/services/fairquote";
import { CoverageNote } from "./coverage-note";

/**
 * In place of a price we couldn't get. Two different things, said differently: we have no
 * checked data for this car or place (where we do), or the service didn't answer (try again).
 */
export function PriceProblem({ error, onRetry }: { error: Error; onRetry: () => void }) {
  if (isNotCovered(error)) {
    return (
      <div role="alert" className="flex flex-col items-center">
        <div className="w-full">
          <EmptyState
            icon={MapPinOff}
            title="We don’t cover this yet"
            description={`${error.message} We’d rather say so than guess a price.`}
          />
        </div>
        <PricedStates />
        <CoverageNote />
      </div>
    );
  }
  return (
    <div role="alert">
      <EmptyState
        icon={RefreshCw}
        title="Prices didn’t load"
        description={error.message}
        action={<Button onClick={onRetry}>Try again</Button>}
      />
    </div>
  );
}
