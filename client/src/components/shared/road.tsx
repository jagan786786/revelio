import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

/** One stop: its stone and piece of road, then what is there. Down the page on a phone, across it on a laptop. */
export const ROAD_STOP = "relative flex gap-5 pb-7 last:pb-0 lg:flex-col lg:gap-4 lg:pb-0";

/** The road from this stop to the next one, dark where it has been travelled. */
export function RoadPiece({
  travelled,
  first,
  last,
}: {
  travelled: boolean;
  first: boolean;
  last: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute bottom-0 left-3 top-0 flex w-7 justify-center lg:bottom-auto lg:left-0 lg:right-0 lg:top-5 lg:h-7 lg:w-auto lg:items-center",
        travelled ? "bg-ink" : "bg-border",
        first && "rounded-t-full lg:rounded-l-full lg:rounded-tr-none",
        last && "rounded-b-full lg:rounded-r-full lg:rounded-bl-none",
      )}
    >
      <span
        className={cn(
          "h-full border-l-2 border-dashed lg:h-0 lg:w-full lg:border-l-0 lg:border-t-2",
          travelled ? "border-stone" : "border-card",
        )}
      />
    </span>
  );
}

/** A numbered stone: green and ticked behind you, yellow for the next stop, grey further on. */
export function RoadStone({
  number,
  status = "next",
}: {
  number: number;
  status?: "done" | "next" | "todo";
}) {
  const done = status === "done";
  return (
    <span
      aria-hidden
      className="relative flex h-[4.25rem] w-[3.25rem] shrink-0 flex-col overflow-hidden rounded-b-[5px] rounded-t-[1.625rem] border-2 border-ink bg-card text-center text-ink lg:ml-6"
    >
      <span
        className={cn(
          "h-5 border-b-2 border-ink",
          done ? "bg-success" : status === "next" ? "bg-stone" : "bg-muted",
        )}
      />
      <span className="flex flex-1 items-center justify-center text-xl font-extrabold">
        {done ? <Check className="size-6 text-success" strokeWidth={3} /> : number}
      </span>
    </span>
  );
}
