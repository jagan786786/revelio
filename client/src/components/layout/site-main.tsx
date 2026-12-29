"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { routes } from "@/config/navigation";
import { useKeepPermissionsFresh } from "@/features/account";
import { PlaceGate, useKeepGuestPlace } from "@/features/place";
import { cn } from "@/lib/utils";

/** Looking around is on white paper; working something out is on the desk. */
const BROWSE: readonly string[] = [routes.cars, routes.compareCars, routes.showrooms];

/** These run edge to edge, and set their own column. */
const EDGE_TO_EDGE: readonly string[] = [routes.home, routes.about];

/** The page itself: in the page's column, except for those that run edge to edge. */
export function SiteMain({ children }: { children: ReactNode }) {
  useKeepPermissionsFresh();
  useKeepGuestPlace();
  const pathname = usePathname() ?? routes.home;
  if (EDGE_TO_EDGE.includes(pathname)) {
    return (
      <main id="main" className="flex-1 bg-card">
        {children}
      </main>
    );
  }
  const looking = BROWSE.some((page) => pathname === page || pathname.startsWith(`${page}/`));
  return (
    <main id="main" className={cn("flex-1", looking && "bg-card")}>
      <div className="container-page pb-12 pt-6 sm:pt-10">
        <PlaceGate>{children}</PlaceGate>
      </div>
    </main>
  );
}
