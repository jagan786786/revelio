import { Check, X } from "lucide-react";
import Link from "next/link";

import { ExampleQuote } from "@/components/shared/example-quote";
import { Button } from "@/components/ui/button";
import { business } from "@/config/business";
import { routes } from "@/config/navigation";
import { ClosingSign } from "./components/closing-sign";
import { InNumbers } from "./components/in-numbers";
import { Promise } from "./components/promise";

const HEADING = "font-display text-balance text-[1.9rem] leading-[1.08] sm:text-[2.6rem]";

const VALUES = [
  {
    title: "Plain words",
    text: "Somebody buying their first car should understand every line of the bill. If a word needs explaining, we explain it beside the price.",
  },
  {
    title: "Open workings",
    text: "We show the tax rates and fees behind each price. You can add them up yourself and get the same answer.",
  },
  {
    title: "Fair to showrooms too",
    text: "When a showroom’s price is fair, we say that just as clearly as when it isn’t. A good dealer has nothing to fear here.",
  },
];
const WE_DO = [
  "Work out a fair on-road price for your pincode",
  "Show what each showroom asks, with the date",
  "Mark the charges you can refuse",
  "Ask showrooms for a better price without naming you",
];
const WE_DONT = [
  "Sell cars, loans or insurance",
  "Take your payment",
  "Sell your name or number",
  "Take money for a higher place in the list",
];

/** Who we are, why we made this, and what we do and don't do. */
export function AboutPage() {
  return (
    <>
      <section className="bg-sign p-2 text-white sm:p-3">
        <div className="rounded-2xl border-[3px] border-white/90 py-12 sm:rounded-3xl sm:py-20">
          <div className="container-page grid items-center gap-x-14 gap-y-10 lg:grid-cols-[1.35fr_1fr] [&>*]:min-w-0">
            <div>
              <h1 className="font-display text-balance text-[2.6rem] leading-[1.02] sm:text-[4.5rem]">
                On your side of the desk.
              </h1>
              <p className="mt-5 max-w-[44ch] text-pretty text-lg text-white/90 sm:text-2xl sm:leading-snug">
                FairQuote shows what a new car really costs where you live, line by line, and which
                showroom asks less for it.
              </p>
            </div>
            <ExampleQuote />
          </div>
        </div>
      </section>
      <div className="container-page">
        <section
          aria-labelledby="why"
          className="grid gap-x-14 gap-y-6 pt-14 sm:pt-20 lg:grid-cols-[1fr_1.9fr] [&>*]:min-w-0"
        >
          <h2 id="why" className={HEADING}>
            Why we made it
          </h2>
          <div className="max-w-[62ch] space-y-5 text-lg leading-relaxed">
            <p>
              The advert says one price. The paper at the showroom says another. In between are road
              tax, registration and insurance, and sometimes a charge that nobody explains.
            </p>
            <p>
              Two showrooms a few kilometres apart can ask different totals for the same car. One
              price for the whole city doesn’t tell you that. You find out at the desk, with a pen
              in your hand.
            </p>
            <p className="font-bold">
              We think you should know before you walk in. So we put every line on the table, for
              every car and every showroom we have checked.
            </p>
          </div>
        </section>

        <Promise />
        <InNumbers />

        <section aria-labelledby="values" className="pt-16 sm:pt-20">
          <h2 id="values" className={HEADING}>
            What matters to us
          </h2>
          <ul className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-3">
            {VALUES.map(({ title, text }) => (
              <li key={title} className="border-t-2 border-ink pt-5">
                <h3 className="text-xl font-extrabold">{title}</h3>
                <p className="mt-2 text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-label="What we do and don’t do"
          className="grid gap-5 pt-16 sm:pt-20 md:grid-cols-2"
        >
          <div className="rounded-xl bg-success-soft p-6 sm:p-8">
            <h2 className="font-display text-2xl">What we do</h2>
            <ul className="mt-4 space-y-3">
              {WE_DO.map((one) => (
                <li key={one} className="flex gap-3">
                  <Check
                    className="mt-0.5 size-5 shrink-0 text-success"
                    strokeWidth={3}
                    aria-hidden
                  />
                  {one}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl bg-danger-soft p-6 sm:p-8">
            <h2 className="font-display text-2xl">What we don’t do</h2>
            <ul className="mt-4 space-y-3">
              {WE_DONT.map((one) => (
                <li key={one} className="flex gap-3">
                  <X className="mt-0.5 size-5 shrink-0 text-danger" strokeWidth={3} aria-hidden />
                  {one}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="mb-16 mt-5 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl border-2 border-ink p-6 sm:mb-20 sm:p-8">
          <p className="min-w-0 flex-[1_1_22rem]">
            <strong>Do you run a showroom?</strong> Show buyers your own prices and answer their
            requests.
            {business && (
              <>
                {" "}
                For anything else, write to{" "}
                <a
                  href={`mailto:${business.contactEmail}`}
                  className="break-words font-semibold text-primary hover:underline"
                >
                  {business.contactEmail}
                </a>
                .
              </>
            )}
          </p>
          <Button asChild variant="outline" className="h-12 border-2 border-ink px-6 font-bold">
            <Link href={routes.dealer}>For dealers</Link>
          </Button>
        </div>
      </div>
      <ClosingSign />
    </>
  );
}
