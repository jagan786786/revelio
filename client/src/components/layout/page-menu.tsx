import { ChevronDown } from "lucide-react";

import { isActiveRoute, type NavItem } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { IntentLink } from "./intent-link";

type Props = {
  /** What the pages are: "Admin". */
  label: string;
  items: NavItem[];
  pathname: string;
  /** A number beside an item (by href), when something is waiting. */
  counts?: Record<string, number>;
};

/**
 * The staff's and dealers' pages: a list at the page's left on a laptop, one line that opens on
 * anything narrower. The header stays the website's own.
 */
export function PageMenu(props: Props) {
  const { label, items, pathname } = props;
  const current = items.find(({ href }) => isActiveRoute(pathname, href));
  return (
    <div className="print:hidden">
      <nav
        aria-label={label}
        className="sticky top-24 hidden max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain rounded-xl border bg-card p-2 shadow-sm lg:block"
      >
        <PageList {...props} />
      </nav>
      {/* The key closes it once another page is open. */}
      <details key={pathname} className="group mb-6 rounded-xl border bg-card shadow-sm lg:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <span className="font-normal text-muted-foreground">{label} menu</span>
          <span className="min-w-0 truncate">{current?.label}</span>
          <ChevronDown
            className="ml-auto size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            aria-hidden
          />
        </summary>
        <nav aria-label={label} className="border-t p-2 sm:columns-2">
          <PageList {...props} />
        </nav>
      </details>
    </div>
  );
}

function PageList({ items, pathname, counts = {} }: Props) {
  return (
    <ul className="space-y-0.5">
      {items.map(({ href, label, icon: Icon }) => {
        const active = isActiveRoute(pathname, href);
        const waiting = counts[href] ?? 0;
        return (
          <li key={href} className="break-inside-avoid">
            <IntentLink
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-offset-[-2px]",
                active && "bg-accent font-semibold text-primary hover:bg-accent",
              )}
            >
              <Icon className="size-[18px] shrink-0 opacity-75" aria-hidden />
              {label}
              {waiting > 0 && (
                <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-foreground">
                  {waiting}
                </span>
              )}
            </IntentLink>
          </li>
        );
      })}
    </ul>
  );
}
