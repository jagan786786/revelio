import { sayDistance } from "@/lib/format";
import { cn } from "@/lib/utils";

/** How far a place is, on the yellow-capped stone that stands beside an Indian highway. */
export function KmStone({ km, className }: { km: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex w-[3.25rem] shrink-0 flex-col overflow-hidden rounded-b-[5px] rounded-t-[1.625rem] border-2 border-ink bg-card text-center text-ink",
        className,
      )}
    >
      <span aria-hidden className="h-4 border-b-2 border-ink bg-stone" />
      <span aria-hidden className="pt-1.5 font-extrabold leading-none tabular-nums">
        {km < 1 ? "<1" : String(km)}
      </span>
      <span aria-hidden className="pb-1.5 pt-0.5 text-[11px] font-semibold leading-none">
        km
      </span>
      <span className="sr-only">{sayDistance(km)} from you</span>
    </span>
  );
}
