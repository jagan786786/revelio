"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { LegalLinks } from "@/components/shared/legal-links";
import { useKeepPermissionsFresh } from "@/features/account";
import { PlaceGate } from "@/features/place";
import { cn } from "@/lib/utils";
import { useMenuOpen, useSidebarCollapsed } from "@/providers/ui-store";
import { AppTopbar } from "./app-topbar";

/**
 * Everything right of the sidebar: the top bar, then the page on the desk background.
 * Its left offset follows the sidebar's width (icons only below 1280 px), and each page fades in on navigation.
 */
export function AppFrame({ children }: { children: ReactNode }) {
  useKeepPermissionsFresh();
  const collapsed = useSidebarCollapsed();
  const menuOpen = useMenuOpen();
  const pathname = usePathname();

  return (
    <div
      inert={menuOpen}
      className={cn(
        "flex min-h-dvh min-w-0 flex-1 flex-col transition-[padding] duration-300 ease-out",
        "md:pl-[4.5rem]",
        !collapsed && "xl:pl-64",
      )}
    >
      <AppTopbar />
      <main id="main" className="flex-1">
        <div
          key={pathname}
          className="mx-auto w-full max-w-6xl px-4 pb-8 pt-6 duration-300 ease-out animate-in fade-in slide-in-from-bottom-2 motion-reduce:animate-none sm:px-6 sm:pt-8 md:pb-10 lg:px-8"
        >
          <PlaceGate>{children}</PlaceGate>
        </div>
      </main>
      <footer className="border-t bg-card/60 print:hidden">
        <p className="mx-auto w-full max-w-6xl px-4 pb-24 pt-4 text-xs text-muted-foreground sm:px-6 md:pb-4 lg:px-8">
          Prices are estimates from checked rates. Confirm the final proforma with your dealer.{" "}
          <LegalLinks className="whitespace-nowrap" />
        </p>
      </footer>
    </div>
  );
}
