import { cn } from "@/lib/utils";

/**
 * A price on a number plate: the one figure a page about a car is for. An electric car's is green, as
 * on the road.
 */
export function PricePlate({
  price,
  electric = false,
  small = false,
  className,
}: {
  price: string;
  electric?: boolean;
  /** One of many, in a list. */
  small?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-stretch overflow-hidden rounded-[10px] border-4 border-ink bg-card",
        electric && "bg-sign text-white",
        small && "rounded-md border-[2.5px]",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "flex w-8 items-end justify-center bg-primary pb-2 text-[11px] font-bold text-primary-foreground",
          small && "w-5 pb-1 text-[7px]",
        )}
      >
        IND
      </span>
      <span
        className={cn(
          "font-display whitespace-nowrap px-4 py-2 text-[1.75rem] leading-[1.15] tabular-nums sm:px-5 sm:text-[2.5rem]",
          small && "px-2.5 py-1 text-xl sm:px-2.5 sm:text-xl",
        )}
      >
        {price}
      </span>
    </span>
  );
}
