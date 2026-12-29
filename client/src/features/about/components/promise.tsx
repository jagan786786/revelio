import { BadgeCheck, Lock } from "lucide-react";
import type { ReactNode } from "react";

import { Struck } from "@/components/shared/pen-marks";
import { Badge } from "@/components/ui/badge";

/** What buyers can count on. Each is how the site works today, shown with a piece of it. */
const PROMISES: { title: string; text: string; piece: ReactNode }[] = [
  {
    title: "The whole bill, line by line",
    text: "Tax, registration, insurance: each on its own line. You see what the law asks for, and what you can say no to.",
    piece: (
      <span className="block w-56 text-sm">
        <span className="flex justify-between border-b py-1.5">
          Road tax <strong className="font-semibold">₹1,97,226</strong>
        </span>
        <span className="flex justify-between py-1.5">
          Handling charges <Struck>₹12,000</Struck>
        </span>
      </span>
    ),
  },
  {
    title: "If we haven’t checked it, we say so",
    text: "Every showroom price tells you whether we have seen it in writing, and how long ago. An estimate is called an estimate.",
    piece: (
      <span className="flex flex-wrap gap-2">
        <Badge variant="success">
          <BadgeCheck aria-hidden />
          Verified
        </Badge>
        <Badge variant="muted">Estimated</Badge>
      </span>
    ),
  },
  {
    title: "Nobody pays to come first",
    text: "Showrooms are listed by price and by distance. There is no place at the top to buy.",
    piece: (
      <span className="flex items-end gap-1.5">
        {[1, 2, 3].map((place) => (
          <span
            key={place}
            className="flex w-11 items-start justify-center rounded-t-md border-2 border-b-0 border-ink pt-1 text-sm font-extrabold first:bg-stone"
            style={{ height: `${String(3.9 - place * 0.7)}rem` }}
          >
            {place}
          </span>
        ))}
        <span className="pb-1 pl-2 text-sm font-semibold">Lowest price first</span>
      </span>
    ),
  },
  {
    title: "Your number stays yours",
    text: "Look around without an account. A showroom gets your name and number only when you choose it.",
    piece: (
      <span className="flex items-center gap-2.5 text-lg font-extrabold tabular-nums tracking-wide">
        <Lock className="size-5 text-success" aria-hidden /> 98••• ••345
      </span>
    ),
  },
];

export function Promise() {
  return (
    <section
      aria-labelledby="promise"
      className="grid gap-x-14 gap-y-8 pt-16 sm:pt-20 lg:grid-cols-[1fr_1.9fr] [&>*]:min-w-0"
    >
      <div>
        <h2
          id="promise"
          className="font-display text-balance text-[1.9rem] leading-[1.08] sm:text-[2.6rem]"
        >
          The FairQuote promise
        </h2>
        <p
          lang="hi-Latn"
          className="mt-4 -rotate-2 font-hand text-[1.7rem] text-danger sm:text-3xl"
        >
          Har rupaye ka hisaab.
        </p>
        <p className="mt-3 max-w-[36ch] text-muted-foreground sm:text-lg">
          Every rupee accounted for, before you sign anything.
        </p>
      </div>
      <ul className="grid gap-x-10 sm:grid-cols-2">
        {PROMISES.map(({ title, text, piece }) => (
          <li key={title} className="flex flex-col border-t-2 border-ink py-6 sm:pb-9">
            <h3 className="text-xl font-extrabold leading-snug">{title}</h3>
            <p className="mt-2 text-muted-foreground">{text}</p>
            <div aria-hidden className="mt-auto flex items-end pt-5 sm:h-24">
              {piece}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
