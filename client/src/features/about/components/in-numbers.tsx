"use client";

import { useQuery } from "@tanstack/react-query";

import { siteConfig } from "@/config/site";
import { statesQuery } from "@/services/fairquote";
import { sayPriced } from "../lib/coverage";

/** How far we have come. Only what we can count; where prices are missing, it says so. */
export function InNumbers() {
  const { data: states } = useQuery(statesQuery());
  if (!states) return null;
  const numbers = [
    [String(states.length), "states you can choose"],
    [`${siteConfig.pincodes.toLocaleString("en-IN")}+`, "pincodes to choose from"],
    ["₹0", "is what a buyer pays us"],
  ] as const;
  return (
    <section aria-labelledby="numbers" className="mt-12 rounded-2xl bg-ink p-6 text-white sm:p-10">
      <h2 id="numbers" className="sr-only">
        FairQuote in numbers
      </h2>
      <dl className="grid gap-6 sm:grid-cols-3 sm:gap-10">
        {numbers.map(([number, what]) => (
          <div key={what} className="flex flex-col-reverse justify-end">
            <dt className="mt-1 text-white/80 sm:text-lg">{what}</dt>
            <dd className="font-display text-[2.4rem] leading-none tabular-nums sm:text-[3.2rem]">
              {number}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-7 border-t border-white/20 pt-5 text-white/80">{sayPriced(states)}</p>
    </section>
  );
}
