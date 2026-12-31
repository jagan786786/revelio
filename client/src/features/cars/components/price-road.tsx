import { formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CarOnSale, Showroom } from "@/services/fairquote";
import { priceLine } from "../lib/price-line";

/**
 * Every showroom's price for this car along one road, with the fair stretch in green. It says in one
 * look what the list under it says in figures, so a screen reader gets the sentence and the list.
 */
export function PriceRoad({ showrooms, car }: { showrooms: readonly Showroom[]; car: CarOnSale }) {
  const line = priceLine(showrooms, car);
  if (!line) return null;
  const { marks, fair, lowest, highest } = line;
  return (
    <figure className="mt-5 rounded-xl border bg-card p-5 sm:p-6">
      <figcaption className="max-w-[60ch] text-lg leading-snug">
        For the same car, {lowest.name} asks{" "}
        <strong className="font-bold">{formatRupees(highest.price - lowest.price)} less</strong>{" "}
        than {highest.name}.
      </figcaption>
      <div aria-hidden className="mt-5">
        <End mark={lowest} />
        <div className="relative my-2 h-9 rounded-full bg-ink">
          <span
            className="absolute inset-y-0 bg-success"
            style={{ left: `${String(fair.from)}%`, width: `${String(fair.to - fair.from)}%` }}
          />
          <span className="absolute inset-x-4 top-1/2 -mt-px border-t-2 border-dashed border-white/45" />
          {marks.map(({ id, name, price, at }) => (
            <span
              key={id}
              title={`${name}, ${formatRupees(price)}`}
              style={{ left: `${String(at)}%` }}
              className={cn(
                "absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-white",
                id === lowest.id && "z-10 size-6 bg-stone",
              )}
            />
          ))}
        </div>
        <End mark={highest} />
        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <span className="h-3 w-6 rounded-full bg-success" /> Fair price here
          </span>
          <span className="flex items-center gap-2">
            <span className="size-4 rounded-full border-2 border-ink bg-white" /> A showroom
          </span>
          <span className="flex items-center gap-2">
            <span className="size-4 rounded-full border-2 border-ink bg-stone" /> The lowest price
          </span>
        </p>
      </div>
    </figure>
  );
}

/** One end's price and name, over or under its mark. It moves back by its own share, so it never sticks out. */
function End({ mark: { at, name, price } }: { mark: { at: number; name: string; price: number } }) {
  return (
    <p className="flex text-sm">
      <span
        className="min-w-0"
        style={{ marginLeft: `${String(at)}%`, transform: `translateX(-${String(at)}%)` }}
      >
        <span className="whitespace-nowrap font-bold tabular-nums">{formatRupees(price)}</span>{" "}
        <span className="text-muted-foreground">{name}</span>
      </span>
    </p>
  );
}
