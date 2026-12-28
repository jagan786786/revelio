"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { routes } from "@/config/navigation";
import { useAccount } from "@/features/account";
import { signInHref } from "@/features/auth";
import { ShortlistButton } from "@/features/wishlist";
import { purchaseHref } from "@/lib/purchase-link";
import type { FairPriceInput } from "@/services/fairquote";

/** The questions that come after the price, each with the page that answers it for this car. */
export function BeforeYouDecide({
  purchase,
  link,
}: {
  purchase: FairPriceInput;
  link: (href: string) => string;
}) {
  const pathname = usePathname() ?? routes.cars;
  const { isLoaded, account } = useAccount();
  const next = [
    [
      routes.costs,
      "What would the loan cost?",
      "The monthly payment, and five years of fuel, service and insurance",
    ],
    [routes.calculator, "Work out the price another way", "For a second car, a company, or a loan"],
    [routes.quoteChecker, "Have a quote for it already?", "See which charges you can refuse"],
    [routes.testDrives, "Book a test drive", "Pick a free time at a showroom near you"],
  ] as const;
  const box = "block rounded-lg border p-4 transition-colors hover:border-primary sm:px-5";
  return (
    <section aria-labelledby="decide">
      <h2 id="decide" className="font-display text-2xl">
        Before you decide
      </h2>
      <ul className="mt-4 space-y-3">
        {next.map(([route, title, text]) => (
          <li key={route}>
            <Link href={purchaseHref(route, purchase)} className={box}>
              <span className="block font-bold text-primary">{title}</span>
              <span className="text-sm text-muted-foreground">{text}</span>
            </Link>
          </li>
        ))}
        {isLoaded && !account && (
          <li>
            <Link href={signInHref(link(pathname))} className={box}>
              <span className="block font-bold text-primary">Tell me when the price drops</span>
              <span className="text-sm text-muted-foreground">
                Sign in, and we save the car and send you an alert
              </span>
            </Link>
          </li>
        )}
      </ul>
      {account && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ShortlistButton purchase={purchase} />
          <p className="text-sm text-muted-foreground">
            On your shortlist you can ask for an alert when the price drops.
          </p>
        </div>
      )}
    </section>
  );
}
