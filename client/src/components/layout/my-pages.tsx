import { ChevronDown } from "lucide-react";
import Link from "next/link";

import { isActiveRoute, myNav, type NavItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

/**
 * What belongs to this buyer: a list at the page's left on a laptop, one line that opens on anything
 * narrower. Never a second bar under the header.
 */
export function MyPages({ pathname }: { pathname: string }) {
  const current = myNav.find(({ href }) => isActiveRoute(pathname, href));
  return (
    <div className="print:hidden">
      <nav aria-label="My purchase" className="sticky top-24 hidden lg:block">
        <PageList current={current} />
      </nav>
      {/* The key closes it once another page is open. */}
      <details key={pathname} className="group mb-6 rounded-xl border bg-card lg:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <span className="font-normal text-muted-foreground">Your pages</span>
          <span className="min-w-0 truncate">{current?.label}</span>
          <ChevronDown
            className="ml-auto size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            aria-hidden
          />
        </summary>
        <nav aria-label="My purchase" className="border-t p-2 sm:columns-2">
          <PageList current={current} />
        </nav>
      </details>
    </div>
  );
}

function PageList({ current }: { current: NavItem | undefined }) {
  return (
    <ul className="space-y-1">
      {myNav.map((item) => {
        const { href, label, icon: Icon } = item;
        const active = item === current;
        return (
          <li key={href} className="break-inside-avoid">
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-card hover:text-primary max-lg:hover:bg-muted",
                active && "bg-card font-semibold text-primary shadow-sm max-lg:bg-accent",
              )}
            >
              <Icon className="size-[18px] shrink-0 opacity-75" aria-hidden />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
