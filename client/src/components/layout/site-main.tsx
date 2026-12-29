"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { isActiveRoute, myNav, routes } from "@/config/navigation";
import { useKeepPermissionsFresh } from "@/features/account";
import { PlaceGate, useKeepGuestPlace } from "@/features/place";
import { cn } from "@/lib/utils";
import { MyPages } from "./my-pages";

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
  // Settings has a list of its own at its left, and is in the account menu.
  const mine = myNav.some(({ href }) => href !== routes.settings && isActiveRoute(pathname, href));
  const page = <PlaceGate>{children}</PlaceGate>;
  return (
    <main id="main" className={cn("flex-1", looking && "bg-card")}>
      <div
        className={cn(
          "container-page pb-12 pt-6 sm:pt-10",
          mine && "lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10 print:block",
        )}
      >
        {mine && <MyPages pathname={pathname} />}
        {mine ? <div className="min-w-0">{page}</div> : page}
      </div>
    </main>
  );
}
