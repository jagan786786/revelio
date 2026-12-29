import Link from "next/link";

import { routes } from "@/config/navigation";
import { sayShowrooms } from "@/features/cars";
import { formatCarPrice } from "@/lib/format";
import type { HomePageState } from "../hooks/use-home-page";

/** Every brand with a price here, each on a sign that points to its cars: from how much, and how many showrooms of it are near. */
export function Brands({ state: { brands, nearBrand } }: { state: HomePageState }) {
  if (brands.length === 0) return null;
  return (
    <section aria-labelledby="brands" className="pt-10 sm:pt-14">
      <h2 id="brands" className="font-display text-2xl sm:text-[1.9rem]">
        Start with a brand
      </h2>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] sm:gap-4">
        {brands.map(({ name, from }) => (
          <li key={name} className="grid min-w-0">
            <Link
              href={`${routes.cars}?brand=${encodeURIComponent(name)}`}
              className="flex flex-col rounded-l-md bg-primary py-4 pl-4 pr-8 text-white [clip-path:polygon(0_0,calc(100%-1.6rem)_0,100%_50%,calc(100%-1.6rem)_100%,0_100%)] hover:bg-ink focus-visible:outline-offset-[-6px] focus-visible:outline-white sm:py-5 sm:pl-6 sm:pr-10"
            >
              <span className="font-display break-words text-xl leading-tight sm:text-2xl">
                {name}
              </span>
              <span className="mt-3 text-sm font-semibold">From {formatCarPrice(from)}</span>
              <span className="text-sm text-white/85">{sayShowrooms(nearBrand(name))}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
