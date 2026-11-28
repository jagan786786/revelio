"use client";

import { FileCheck2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/button";
import { isActiveRoute, mainNav, routes } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

export function SiteHeader() {
  const pathname = usePathname() ?? routes.home;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-0.5 md:flex lg:gap-1">
          {mainNav.map(({ href, label, icon: Icon }) => {
            const active = isActiveRoute(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-2.5 text-sm font-medium transition-colors lg:px-3",
                  active
                    ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
        <Button asChild size="sm" className="hidden shrink-0 lg:inline-flex">
          <Link href={routes.quoteChecker}>
            <FileCheck2 />
            Check my quote
          </Link>
        </Button>
      </div>
    </header>
  );
}
