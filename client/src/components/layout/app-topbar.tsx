"use client";

import { FileCheck2, MapPin, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/button";
import { navItemFor, routes } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { DataSourceBadge } from "./data-source-badge";
import { Logo } from "./logo";

/** The white bar above every page: where you are on the left, context and actions on the right. */
export function AppTopbar() {
  const pathname = usePathname() ?? routes.home;
  const current = navItemFor(pathname);
  const onAudit = pathname.startsWith(routes.quoteChecker);
  const Icon = current?.icon;

  return (
    <header className="sticky top-0 z-20 border-b bg-card/90 shadow-[0_1px_12px_-6px_rgb(16_34_61/0.18)] backdrop-blur-md supports-[backdrop-filter]:bg-card/80 print:hidden">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="md:hidden">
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

        <div className="flex items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium lg:inline-flex">
            <MapPin className="size-3.5 text-primary" aria-hidden />
            {siteConfig.region}
          </span>
          <DataSourceBadge className="md:hidden lg:inline-flex" />
          {!onAudit && (
            <Button asChild size="sm" className="hidden shadow-sm sm:inline-flex">
              <Link href={routes.quoteChecker}>
                <FileCheck2 />
                Audit a quote
              </Link>
            </Button>
          )}
          <Link
            href={routes.profile}
            aria-label="Account"
            className="hidden size-9 items-center justify-center rounded-full border bg-background text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary md:flex"
          >
            <UserRound className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  );
}
