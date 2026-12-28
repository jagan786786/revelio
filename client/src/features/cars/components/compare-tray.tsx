import Link from "next/link";

import { Button } from "@/components/ui/button";
import { compareHref } from "../lib/cars";
import type { CarOnSale } from "@/services/fairquote";

/** The cars picked to compare, at the bottom of the window (on a phone above the bottom bar). */
export function CompareTray({
  picked,
  link,
  onClear,
}: {
  picked: CarOnSale[];
  link: (href: string) => string;
  onClear: () => void;
}) {
  if (picked.length === 0) return null;
  return (
    <section
      aria-label="Cars to compare"
      className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 border-t border-white/15 bg-ink text-white md:bottom-0 print:hidden"
    >
      <div className="container-page flex flex-wrap items-center gap-x-5 gap-y-2 py-3">
        <p className="min-w-0 flex-[1_1_14rem] text-sm">
          <span className="text-white/75">To compare: </span>
          <span className="font-semibold">
            {picked.map(({ variant }) => `${variant.model} ${variant.variant}`).join(", ")}
          </span>
          {picked.length === 1 && <span className="text-white/75">. Pick one more.</span>}
        </p>
        <div className="flex gap-2">
          {picked.length > 1 && (
            <Button
              asChild
              className="h-11 bg-highlight font-bold text-ink hover:bg-highlight/90 focus-visible:outline-white"
            >
              <Link href={link(compareHref(picked.map(({ variant }) => variant.id)))}>
                Compare these cars
              </Link>
            </Button>
          )}
          <Button
            variant="ghost"
            className="h-11 text-white hover:bg-white/10 hover:text-white focus-visible:outline-white"
            onClick={onClear}
          >
            Clear
          </Button>
        </div>
      </div>
    </section>
  );
}
