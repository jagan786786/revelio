import { cn } from "@/lib/utils";

/** A price on a number plate: the one figure a page about a car is for. */
export function PricePlate({ price, className }: { price: string; className?: string }) {
  return (
    <p
      aria-live="polite"
      className={cn(
        "inline-flex items-stretch overflow-hidden rounded-[10px] border-4 border-ink bg-card",
        className,
      )}
    >
      <span
        aria-hidden
        className="flex w-8 items-end justify-center bg-primary pb-2 text-[11px] font-bold text-primary-foreground"
      >
        IND
      </span>
      <span className="font-display whitespace-nowrap px-4 py-2 text-[1.75rem] leading-[1.15] tabular-nums sm:px-5 sm:text-[2.5rem]">
        {price}
      </span>
    </p>
  );
}
