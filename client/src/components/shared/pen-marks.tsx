import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type StruckProps = {
  children: ReactNode;
  /** Draw the strike on load after this many ms (motion-safe only). Omit for a static mark. */
  animateAt?: number;
  className?: string;
};

/** An amount crossed out in red pen: what the buyer can question or refuse. */
export function Struck({ children, animateAt, className }: StruckProps) {
  return (
    <span className={cn("relative inline-block text-muted-foreground", className)}>
      <span className="sr-only">flagged: </span>
      {children}
      <span
        aria-hidden
        className={cn(
          "absolute -inset-x-1.5 top-[52%] h-[2px] origin-left -rotate-[5deg] rounded-full bg-danger",
          animateAt !== undefined && "motion-safe:animate-pen-strike",
        )}
        style={animateAt !== undefined ? { animationDelay: `${animateAt}ms` } : undefined}
      />
    </span>
  );
}

/** An amount marked with the highlighter: the fair figure. */
export function FairMark({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("mark-fair", className)}>{children}</span>;
}
