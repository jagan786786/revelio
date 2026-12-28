"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { isActiveRoute, myNav, routes } from "@/config/navigation";
import { useKeepPermissionsFresh } from "@/features/account";
import { PlaceGate, useKeepGuestPlace } from "@/features/place";
import { cn } from "@/lib/utils";

/** Looking around is on white paper; working something out is on the desk. */
const BROWSE: readonly string[] = [routes.cars, routes.compareCars, routes.showrooms];

/** The page itself. The home page runs edge to edge; every other one sits in the page's column. */
export function SiteMain({ children }: { children: ReactNode }) {
  useKeepPermissionsFresh();
  useKeepGuestPlace();
  const pathname = usePathname() ?? routes.home;
  if (pathname === routes.home) {
    return (
      <main id="main" className="flex-1 bg-card">
        {children}
      </main>
    );
  }
  const looking = BROWSE.some((page) => pathname === page || pathname.startsWith(`${page}/`));
  return (
    <>
      {myNav.some(({ href }) => isActiveRoute(pathname, href)) && <MyPages pathname={pathname} />}
      <main id="main" className={cn("flex-1", looking && "bg-card")}>
        <div className="container-page pb-12 pt-6 sm:pt-10">
          <PlaceGate>{children}</PlaceGate>
        </div>
      </main>
    </>
  );
}

/** What belongs to this buyer, side by side: a row that scrolls where it doesn't fit. */
function MyPages({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="My purchase" className="border-b bg-card print:hidden">
      <ul className="container-page flex gap-1 overflow-x-auto py-2 [scrollbar-width:none]">
        {myNav.map(({ href, label }) => {
          const active = isActiveRoute(pathname, href);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center rounded-full px-4 text-sm font-semibold transition-colors hover:bg-muted focus-visible:outline-offset-[-2px]",
                  active && "bg-ink text-white hover:bg-ink",
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
