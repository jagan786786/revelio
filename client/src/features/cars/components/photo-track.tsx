"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { LinkedCredit } from "@/components/shared/car-photo";
import { photoTitle } from "@/lib/photo-labels";
import { cn } from "@/lib/utils";
import { photoUrl, type CarPhoto } from "@/services/fairquote";

/**
 * Photos side by side in a row that a finger, the arrows and the small pictures under it all move. The
 * row's own position says which one is shown, so the three can't disagree.
 */
export function PhotoTrack({
  photos,
  name,
  start = 0,
  whole = false,
  corner,
  onShown,
}: {
  photos: CarPhoto[];
  /** The car. */
  name: string;
  /** The one to begin with. */
  start?: number;
  /** All of each photo, on the full screen; else it fills its frame. */
  whole?: boolean;
  /** A button over the top right corner. */
  corner?: ReactNode;
  onShown?: (index: number) => void;
}) {
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(start);
  const count = photos.length;

  const go = useCallback((to: number, behavior: ScrollBehavior = "smooth") => {
    const row = track.current;
    row?.scrollTo?.({ left: to * row.clientWidth, behavior });
    if (row && row.clientWidth === 0) setIndex(to); // not laid out: there is nothing to scroll
  }, []);
  // Where it begins, before anything is painted twice.
  useEffect(() => {
    if (start > 0) go(start, "instant");
  }, [start, go]);

  const follow = () => {
    const row = track.current;
    if (!row || row.clientWidth === 0) return;
    const now = Math.round(row.scrollLeft / row.clientWidth);
    if (now === index) return;
    setIndex(now);
    onShown?.(now);
  };
  const shown = photos[index] ?? photos[0];
  const arrow =
    "absolute top-1/2 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-card/95 text-ink shadow-md hover:text-primary disabled:hidden";

  return (
    <div
      className={cn("min-w-0", whole && "flex h-full flex-col")}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(Math.min(count - 1, index + 1));
        else if (event.key === "ArrowLeft") go(Math.max(0, index - 1));
      }}
    >
      <div className={cn("relative", whole && "min-h-0 flex-1")}>
        <ul
          ref={track}
          onScroll={follow}
          className={cn(
            "flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden",
            whole ? "h-full" : "aspect-[16/10] rounded-xl bg-background",
          )}
        >
          {photos.map((photo, at) => (
            <li
              key={photo.id}
              className="size-full shrink-0 snap-center"
              aria-hidden={at !== index}
            >
              <img
                src={photoUrl(photo.id)}
                alt={`${name}: ${photoTitle(photo)}`}
                width={photo.width}
                height={photo.height}
                crossOrigin="anonymous"
                loading={at === start ? "eager" : "lazy"}
                className={cn("size-full", whole ? "object-contain" : "object-cover")}
              />
            </li>
          ))}
        </ul>
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              disabled={index === 0}
              onClick={() => go(index - 1)}
              className={cn(arrow, "left-3")}
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              disabled={index >= count - 1}
              onClick={() => go(index + 1)}
              className={cn(arrow, "right-3")}
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </>
        )}
        {corner}
      </div>
      {shown && (
        <p
          aria-live="polite"
          className={cn("mt-2 flex flex-wrap items-baseline gap-x-3 text-sm", whole && "px-1")}
        >
          <strong className="font-semibold">{photoTitle(shown)}</strong>
          <span className="tabular-nums opacity-75">
            {index + 1} of {count}
          </span>
          <span className="text-xs opacity-75">
            <LinkedCredit photo={shown} />
          </span>
        </p>
      )}
      {count > 1 && (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {photos.map((photo, at) => (
            <li key={photo.id} className="shrink-0">
              <button
                type="button"
                aria-label={`Show ${photoTitle(photo)}, photo ${String(at + 1)}`}
                aria-current={at === index ? "true" : undefined}
                onClick={() => go(at)}
                className={cn(
                  "block h-12 w-[4.75rem] cursor-pointer overflow-hidden rounded-md border-2 border-transparent opacity-75 hover:opacity-100 focus-visible:outline-offset-[-2px]",
                  at === index && "border-primary opacity-100",
                )}
              >
                <img
                  src={photoUrl(photo.id)}
                  alt=""
                  crossOrigin="anonymous"
                  loading="lazy"
                  className="size-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
