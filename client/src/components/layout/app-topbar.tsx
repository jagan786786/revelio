"use client";

import { FileCheck2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/button";
import { navItemFor, routes } from "@/config/navigation";
import { DataSourceBadge } from "./data-source-badge";
import { Logo } from "./logo";

/** The bar above every page: the logo on phones, the current section on desktop. */
export function AppTopbar() {
  const pathname = usePathname() ?? routes.home;
  const current = navItemFor(pathname);
  const onAudit = pathname.startsWith(routes.quoteChecker);

  return (
    <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur print:hidden">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="md:hidden">
          <Logo />
        </div>
        <p className="hidden text-sm font-medium text-muted-foreground md:block">
          {current ? current.label : "FairQuote"}
        </p>
        <div className="flex items-center gap-3">
          <DataSourceBadge className="md:hidden" />
          {!onAudit && (
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link href={routes.quoteChecker}>
                <FileCheck2 />
                Audit a quote
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
