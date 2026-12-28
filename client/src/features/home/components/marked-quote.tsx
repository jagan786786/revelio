import Link from "next/link";

import { FairMark, Struck } from "@/components/shared/pen-marks";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";

/** What we do with a dealer's quote, shown on an example one. */
export function MarkedQuote() {
  return (
    <section
      aria-labelledby="quote"
      className="grid items-center gap-10 py-14 sm:py-16 lg:grid-cols-2 lg:gap-14 [&>*]:min-w-0"
    >
      <div className="paper mx-1 border p-6 sm:-rotate-[1.2deg] sm:p-7">
        <p className="border-b-2 border-ink pb-3 font-bold">An example quote</p>
        <dl>
          <div className="flex justify-between gap-4 border-b py-3">
            <dt>Road tax</dt>
            <dd className="tabular-nums">
              <FairMark>₹1,97,226</FairMark>
            </dd>
          </div>
          <div className="flex justify-between gap-4 border-b py-3">
            <dt>Handling charges</dt>
            <dd className="tabular-nums">
              <Struck>₹12,000</Struck>
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt>Accessories pack</dt>
            <dd className="tabular-nums">
              <Struck>₹25,000</Struck>
            </dd>
          </div>
        </dl>
        <p className="text-right font-hand text-xl text-danger sm:text-2xl">
          You can say no to ₹37,000
        </p>
      </div>
      <div className="flex flex-col items-start gap-4">
        <h2
          id="quote"
          className="font-display text-balance text-[1.6rem] leading-[1.12] sm:text-[2.1rem]"
        >
          Already have a quote? We’ll mark it up.
        </h2>
        <p className="max-w-[44ch] text-muted-foreground">
          Type in the dealer’s charges. We show which ones the law asks for, which are too high, and
          which you can refuse.
        </p>
        <Button
          asChild
          variant="outline"
          className="h-12 border-2 border-primary px-6 text-base font-bold text-primary"
        >
          <Link href={routes.quoteChecker}>Check my quote</Link>
        </Button>
      </div>
    </section>
  );
}
