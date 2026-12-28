import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { compareHref, priceOf, titleOf, type CarModel } from "@/features/cars";
import { formatCarPrice } from "@/lib/format";

/** Three cars of different brands, and the page that compares them. */
export function BesideEachOther({ models }: { models: CarModel[] }) {
  const cars = models.flatMap(({ cars: [cheapest] }) => cheapest ?? []);
  const enough = cars.length > 1;
  return (
    <section
      aria-labelledby="beside"
      className="mt-14 grid items-center gap-8 rounded-2xl bg-ink p-6 text-white sm:mt-16 sm:p-10 lg:grid-cols-2 [&>*]:min-w-0"
    >
      <div className="flex flex-col items-start gap-4">
        <h2
          id="beside"
          className="font-display text-balance text-[1.6rem] leading-[1.12] sm:text-[2.1rem]"
        >
          {enough ? `${titleOf(cars)}? Put them side by side.` : "Put cars side by side."}
        </h2>
        <p className="max-w-[42ch] text-white/80">
          Any three cars from any brand: on-road price, size, mileage, monthly loan and the nearest
          showroom.
        </p>
        <Button
          asChild
          className="h-12 bg-highlight px-6 text-base font-bold text-ink hover:bg-highlight/90 focus-visible:outline-white"
        >
          <Link
            href={enough ? compareHref(cars.map(({ variant }) => variant.id)) : routes.compareCars}
          >
            Compare cars
          </Link>
        </Button>
      </div>
      {enough && (
        <ul className="grid auto-cols-fr grid-flow-col gap-2.5 sm:gap-3">
          {cars.map((car) => (
            <li
              key={car.variant.id}
              className="min-w-0 rounded-[10px] bg-white/10 px-2 py-5 text-center sm:px-3 sm:py-7"
            >
              <span className="block text-[13px] text-white/70">{car.variant.brand}</span>
              <span className="font-display mt-1 block break-words sm:text-xl">
                {car.variant.model}
              </span>
              <span className="mt-2 block text-[13px] text-white/80 sm:text-base">
                {formatCarPrice(priceOf(car))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
