import Link from "next/link";

import { ROAD_STOP, RoadPiece, RoadStone } from "@/components/shared/road";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";

const STOPS = [
  {
    title: "Tell us where you are",
    text: "Road tax is different in every state, so each price starts with your pincode.",
  },
  {
    title: "See the real price",
    text: "What the car costs on the road, not the number from the advert.",
  },
  {
    title: "Let showrooms compete",
    text: "Ask up to five at once. They don’t see each other’s offers, or who you are.",
  },
  {
    title: "Drive it, then sign",
    text: "Book a test drive, check the final bill with us, and pay at the showroom.",
  },
];

/** From the first look to the keys, as four stops on a road. */
export function HowItWorks() {
  return (
    <section aria-labelledby="how" className="pt-16 sm:pt-20">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <h2
          id="how"
          className="font-display text-balance text-[1.9rem] leading-[1.08] sm:text-[2.6rem]"
        >
          From the advert to the keys
        </h2>
        <Button asChild className="h-12 px-6 text-base font-bold">
          <Link href={routes.cars}>Find my car</Link>
        </Button>
      </div>
      <ol className="mt-8 lg:mt-10 lg:grid lg:grid-cols-4">
        {STOPS.map(({ title, text }, at) => (
          <li key={title} className={ROAD_STOP}>
            <RoadPiece travelled first={at === 0} last={at === STOPS.length - 1} />
            <RoadStone number={at + 1} />
            <div className="min-w-0 flex-1 lg:pl-6 lg:pr-8">
              <h3 className="text-xl font-extrabold leading-snug">{title}</h3>
              <p className="mt-1.5 text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
