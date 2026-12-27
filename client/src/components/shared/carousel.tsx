"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

type CarouselProps = {
  /** Names the carousel for screen readers, e.g. "Buying tips". */
  label: string;
  slides: ReactNode[];
  /**
   * Width of one slide, as Tailwind classes. Full width by default. The carousel is a container, so
   * use container widths (`@lg:`): the room it has depends on the sidebar, not only on the window.
   */
  slideClassName?: string;
  /** Advance every this many ms. Off by default; never runs with reduced motion. */
  autoplayMs?: number;
  /** Where the arrows go: over the slides (banners) or in the header row (card rows). */
  controls?: "overlay" | "header";
  header?: ReactNode;
  className?: string;
};

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * A scroll-snap carousel. Touch and trackpad scrolling work natively; the arrows and dots
 * scroll the same track, so there's one source of truth for the position. Autoplay pauses
 * while the pointer or keyboard focus is inside, and loops back to the first slide.
 * When its own width changes (a turned phone, the sidebar), it stays on the slide it was on.
 */
export function Carousel({
  label,
  slides,
  slideClassName = "w-full",
  autoplayMs,
  controls = "overlay",
  header,
  className,
}: CarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const [paused, setPaused] = useState(false);

  const slideElements = () =>
    Array.from(trackRef.current?.children ?? []).filter(
      (child): child is HTMLElement => child instanceof HTMLElement,
    );

  const scrollToIndex = useCallback((target: number) => {
    const track = trackRef.current;
    const slide = track?.children[target];
    if (!track || !(slide instanceof HTMLElement)) return;
    track.scrollTo({
      left: slide.offsetLeft - track.offsetLeft,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, []);

  // Keep the dots and arrows in step with the scroll position, however it changed.
  const syncPosition = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const left = track.scrollLeft;
    const children = Array.from(track.children).filter(
      (child): child is HTMLElement => child instanceof HTMLElement,
    );
    let nearest = 0;
    children.forEach((child, childIndex) => {
      const offset = child.offsetLeft - track.offsetLeft;
      const best = children[nearest];
      if (best && Math.abs(offset - left) < Math.abs(best.offsetLeft - track.offsetLeft - left)) {
        nearest = childIndex;
      }
    });
    indexRef.current = nearest;
    setIndex(nearest);
    setAtStart(left <= 2);
    setAtEnd(left + track.clientWidth >= track.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    syncPosition();
    track.addEventListener("scroll", syncPosition, { passive: true });
    // Slides are as wide as the track allows, so a new width leaves it between two of them.
    let width = track.clientWidth;
    const observer = new ResizeObserver(() => {
      if (track.clientWidth === width) return;
      width = track.clientWidth;
      const slide = track.children[indexRef.current];
      if (slide instanceof HTMLElement) {
        track.scrollTo({ left: slide.offsetLeft - track.offsetLeft, behavior: "instant" });
      }
      syncPosition();
    });
    observer.observe(track);
    return () => {
      track.removeEventListener("scroll", syncPosition);
      observer.disconnect();
    };
  }, [syncPosition]);

  useEffect(() => {
    if (!autoplayMs || paused || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      scrollToIndex(atEnd ? 0 : index + 1);
    }, autoplayMs);
    return () => window.clearInterval(timer);
  }, [autoplayMs, paused, index, atEnd, scrollToIndex]);

  const step = (direction: 1 | -1) => {
    const count = slideElements().length;
    scrollToIndex(Math.max(0, Math.min(count - 1, index + direction)));
  };

  const arrowClass =
    "flex size-9 items-center justify-center rounded-full border bg-card text-foreground shadow-sm transition-all duration-200 hover:border-primary/40 hover:text-primary disabled:pointer-events-none disabled:opacity-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  const arrows = (
    <>
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={atStart}
        aria-label="Previous slide"
        className={arrowClass}
      >
        <ChevronLeft className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => step(1)}
        disabled={atEnd}
        aria-label="Next slide"
        className={arrowClass}
      >
        <ChevronRight className="size-4" aria-hidden />
      </button>
    </>
  );

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className={cn("@container relative", className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      {(header || controls === "header") && (
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="min-w-0">{header}</div>
          {controls === "header" && <div className="hidden shrink-0 gap-2 @md:flex">{arrows}</div>}
        </div>
      )}

      <div className="relative">
        <div
          ref={trackRef}
          aria-live={autoplayMs && !paused ? "off" : "polite"}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pb-1 [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
        >
          {slides.map((slide, slideIndex) => (
            <div
              key={slideIndex}
              role="group"
              aria-roledescription="slide"
              aria-label={`${String(slideIndex + 1)} of ${String(slides.length)}`}
              className={cn("shrink-0 snap-start", slideClassName)}
            >
              {slide}
            </div>
          ))}
        </div>

        {controls === "overlay" && (
          <div className="pointer-events-none absolute inset-y-0 left-3 right-3 hidden items-center justify-between @2xl:flex [&>button]:pointer-events-auto">
            {arrows}
          </div>
        )}
      </div>

      {controls === "overlay" && slides.length > 1 && (
        <div className="mt-1 flex justify-center">
          {slides.map((_, dotIndex) => (
            <button
              key={dotIndex}
              type="button"
              onClick={() => scrollToIndex(dotIndex)}
              aria-label={`Go to slide ${String(dotIndex + 1)}`}
              aria-current={dotIndex === index ? "true" : undefined}
              // The dot is small; the button round it is big enough for a thumb.
              className="group flex h-7 min-w-7 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300 ease-out",
                  dotIndex === index
                    ? "w-6 bg-primary"
                    : "w-1.5 bg-border group-hover:bg-muted-foreground/40",
                )}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
