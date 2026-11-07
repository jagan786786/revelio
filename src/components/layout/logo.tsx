import { CarFront } from "lucide-react";
import Link from "next/link";

import { routes } from "@/config/navigation";
import { siteConfig } from "@/config/site";

export function Logo({ showRegion = false }: { showRegion?: boolean }) {
  return (
    <Link
      href={routes.home}
      className="flex items-center gap-2.5"
      aria-label={`${siteConfig.name} home`}
    >
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <CarFront className="size-5" aria-hidden />
      </span>
      <span className="text-lg font-bold tracking-tight">{siteConfig.name}</span>
      {showRegion && (
        <span className="hidden rounded-md bg-muted px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:inline-flex">
          {siteConfig.region} demo
        </span>
      )}
    </Link>
  );
}
