import type { ReactNode } from "react";

import { PageGuide } from "@/components/shared/page-guide";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
};

/**
 * The title row at the top of a page. App-sized, not a landing-page headline: the numbers
 * and sections below it carry the page, so the header stays to one or two lines. Its buttons go
 * under it when they don't fit beside it, however wide the window is. Under them the page's guide, closed.
 */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn("mb-6 flex flex-wrap items-center justify-between gap-4", className)}>
      <div className="min-w-0 flex-[1_1_20rem]">
        <h1 className="font-display text-balance text-[1.7rem] leading-[1.1] sm:text-[2.2rem]">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-2xl text-pretty text-[15px] leading-6 text-muted-foreground sm:text-base">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex max-w-full flex-wrap gap-2">{actions}</div>}
      <PageGuide className="basis-full" />
    </header>
  );
}
