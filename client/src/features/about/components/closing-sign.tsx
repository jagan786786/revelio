import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";

/** The last sign before the exit: where to go from here. Runs edge to edge. */
export function ClosingSign() {
  return (
    <section aria-labelledby="next-stop" className="bg-sign p-2 text-white sm:p-3">
      <div className="rounded-2xl border-[3px] border-white/90 py-10 sm:rounded-3xl sm:py-14">
        <div className="container-page flex flex-wrap items-center justify-between gap-x-10 gap-y-6">
          <h2
            id="next-stop"
            className="font-display text-balance text-[2rem] leading-[1.05] sm:text-[3rem]"
          >
            Next stop: your new car.
          </h2>
          <div className="flex flex-wrap gap-3">
            <Button
              asChild
              className="h-14 bg-white px-7 text-lg font-bold text-ink hover:bg-white/90 focus-visible:outline-white"
            >
              <Link href={routes.cars}>Find my car</Link>
            </Button>
            <Button
              asChild
              variant="ghost"
              className="h-14 border-2 border-white px-7 text-lg font-bold text-white hover:bg-white/15 hover:text-white focus-visible:outline-white"
            >
              <Link href={routes.showrooms}>Showrooms near me</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
