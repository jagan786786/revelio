import { IndianRupee, LockKeyhole, Upload } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { ProformaSheet } from "./proforma-sheet";

export function Hero() {
  return (
    <section className="grid items-center gap-14 pb-16 pt-4 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12 lg:pb-24 lg:pt-10">
      <div className="max-w-xl">
        <h1 className="font-display text-balance text-[2.75rem] leading-[0.98] sm:text-6xl lg:text-[4.25rem]">
          Your dealer’s quote, checked line by line.
        </h1>
        <p className="mt-6 max-w-md text-pretty text-lg leading-8 text-muted-foreground">
          See what you must pay by law, what you can negotiate, and what you can refuse — before you
          sign at the showroom.
        </p>
        <div className="mt-9 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 px-6 text-base">
            <Link href={routes.quoteChecker}>
              <Upload />
              Check my quote
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 bg-card px-6 text-base">
            <Link href={routes.calculator}>
              <IndianRupee />
              Calculate a fair price
            </Link>
          </Button>
        </div>
        <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <LockKeyhole className="size-4 text-success" aria-hidden />
          No sign-up needed. We never share your number with dealers.
        </p>
      </div>
      <ProformaSheet />
    </section>
  );
}
