"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/button";
import { navItemFor, routes } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { openMenu, useMenuOpen } from "@/providers/ui-store";
import { Logo } from "./logo";
import { UserMenu } from "./user-menu";
import { NotificationBell } from "@/features/notifications";

/** The white bar above every page: where you are on the left, context and actions on the right. */
export function WorkTopbar() {
  const pathname = usePathname() ?? routes.home;
  const current = navItemFor(pathname);
  const Icon = current?.icon;
  const menuOpen = useMenuOpen();

  return (
    <header className="sticky top-0 z-20 border-b bg-card/90 shadow-[0_1px_12px_-6px_rgb(16_34_61/0.18)] backdrop-blur-md supports-[backdrop-filter]:bg-card/80 print:hidden">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <div className="flex shrink-0 items-center gap-2 md:hidden">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10"
            aria-label="Menu"
            aria-haspopup="true"
            aria-expanded={menuOpen}
            aria-controls="app-menu"
            onClick={(event) => openMenu(event.currentTarget)}
          >
            <Menu aria-hidden />
          </Button>
          <Logo />
        </div>

        <div className="hidden min-w-0 items-center gap-3 md:flex">
          {Icon && (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
              <Icon className="size-[18px]" aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <Link
              href={routes.home}
              className="block text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              {siteConfig.name}
            </Link>
            <p className="truncate text-[15px] font-bold leading-tight">
              {current ? current.label : siteConfig.name}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <NotificationBell />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
