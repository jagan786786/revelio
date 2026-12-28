"use client";

import { ChevronDown, CircleHelp } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { authRoutes } from "@/config/clerk";
import { routes } from "@/config/navigation";
import type { PageGuide as Guide } from "@/config/page-guides";
import { cn } from "@/lib/utils";

const { privacy, terms, ...pages } = routes;
/** The privacy policy and the terms are read, not used: they have none. */
export const WITHOUT_GUIDE: readonly string[] = [privacy, terms];
/** One car, one showroom: one guide for all of them. */
export const DYNAMIC_PAGES = ["/cars/[id]", "/showrooms/[id]"] as const;
const withGuide = new Set<string>([
  ...Object.values(pages),
  ...DYNAMIC_PAGES,
  authRoutes.signIn,
  authRoutes.signUp,
]);

const ONE_OF_THEM = /^(\/cars|\/showrooms)\/[^/]+$/;

/**
 * "How this page works": one closed line under a page's title, for whoever wants it. The texts of all
 * pages are fetched when the first one is opened, so nobody waits for them (config/page-guides.ts).
 */
export function PageGuide({ className }: { className?: string }) {
  const path = usePathname()?.replace(ONE_OF_THEM, "$1/[id]");
  const [guides, setGuides] = useState<Readonly<Record<string, Guide>> | "failed" | null>(null);
  if (!path || !withGuide.has(path)) return null;

  const load = () => {
    if (guides !== null && guides !== "failed") return;
    setGuides(null);
    import("@/config/page-guides").then(
      ({ pageGuides }) => setGuides(pageGuides),
      () => setGuides("failed"),
    );
  };
  const guide = guides === "failed" ? undefined : guides?.[path];
  return (
    <details
      key={path}
      className={cn("group text-sm print:hidden", className)}
      onToggle={(event) => event.currentTarget.open && load()}
    >
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md py-1 font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <CircleHelp className="size-4" aria-hidden />
        How this page works
        <ChevronDown
          className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden
        />
      </summary>
      <div className="mt-2 max-w-2xl space-y-2.5 rounded-xl border bg-card p-4 leading-6">
        {guide ? (
          <>
            <p className="font-medium">{guide.about}</p>
            <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
              {guide.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {guide.tip && (
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Good to know:</span> {guide.tip}
              </p>
            )}
          </>
        ) : (
          <p role="status" className="text-muted-foreground">
            {guides === "failed" ? "This didn’t load. Close it and open it again." : "Loading…"}
          </p>
        )}
      </div>
    </details>
  );
}
