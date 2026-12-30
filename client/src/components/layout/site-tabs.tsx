"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isActiveRoute, routes, siteTabs } from "@/config/navigation";
import { cn } from "@/lib/utils";

/** A phone's bottom bar: the whole website in five thumbs' reach. */
export function SiteTabs() {
  const pathname = usePathname() ?? routes.home;
  return (
    <nav
      aria-label="Bottom"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card px-1 pb-[max(env(safe-area-inset-bottom),0.25rem)] pt-1 md:hidden print:hidden"
    >
      {siteTabs.map(({ href, shortLabel, icon: Icon }) => {
        const active = isActiveRoute(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-semibold transition-colors duration-150 active:bg-accent",
              active ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Icon className="size-[22px]" aria-hidden />
            {shortLabel}
          </Link>
        );
      })}
    </nav>
  );
}
