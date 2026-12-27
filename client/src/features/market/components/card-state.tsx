import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

/** One card's own loading and error, so the others stay usable. */
export function CardState<T>({
  query,
  children,
}: {
  query: Pick<UseQueryResult<T>, "data" | "isError" | "refetch">;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
        <span>These figures didn’t load.</span>
        <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <p role="status" className="py-6 text-sm text-muted-foreground">
      Loading…
    </p>
  );
}

/** Said wherever a figure is held back. It never says how many showrooms there are. */
export const NotEnough = ({ minDealers }: { minDealers: number }) => (
  <p role="status" className="rounded-lg bg-muted/60 p-4 text-sm">
    <strong>Not enough data yet.</strong> We show a figure once at least {minDealers} different
    showrooms are behind it, so that one unusual price can’t mislead you.
  </p>
);
