import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Carousel } from "@/components/shared/carousel";

const slides = ["One", "Two", "Three"].map((text) => <p key={text}>{text}</p>);

function stubMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({
      matches: reduce,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  );
}

describe("Carousel", () => {
  let scrollTo: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    scrollTo = vi.fn();
    HTMLElement.prototype.scrollTo = scrollTo as unknown as HTMLElement["scrollTo"];
    stubMotion(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("labels the carousel and each slide for screen readers", () => {
    render(<Carousel label="Tips" slides={slides} />);

    expect(screen.getByRole("region", { name: "Tips" })).toHaveAttribute(
      "aria-roledescription",
      "carousel",
    );
    expect(screen.getAllByRole("group").map((slide) => slide.getAttribute("aria-label"))).toEqual([
      "1 of 3",
      "2 of 3",
      "3 of 3",
    ]);
  });

  it("starts on the first slide with no way back", () => {
    render(<Carousel label="Tips" slides={slides} />);

    expect(screen.getByRole("button", { name: "Previous slide" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Go to slide 1" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("scrolls the track when a dot is pressed", () => {
    render(<Carousel label="Tips" slides={slides} />);
    fireEvent.click(screen.getByRole("button", { name: "Go to slide 3" }));

    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ behavior: "smooth" }));
  });

  it("advances on its own, but not while hovered", () => {
    vi.useFakeTimers();
    render(<Carousel label="Banner" slides={slides} autoplayMs={1000} />);

    act(() => vi.advanceTimersByTime(1000));
    expect(scrollTo).toHaveBeenCalledTimes(1);

    fireEvent.mouseEnter(screen.getByRole("region", { name: "Banner" }));
    act(() => vi.advanceTimersByTime(3000));
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("stays on its slide when its own width changes, not only the window's", () => {
    let resized = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    render(<Carousel label="Tips" slides={slides} />);
    const track = screen.getAllByRole("group")[0]!.parentElement!;
    let width = 600;
    Object.defineProperty(track, "clientWidth", { get: () => width });
    Array.from(track.children).forEach((slide, position) => {
      Object.defineProperty(slide, "offsetLeft", { get: () => position * width });
    });
    act(resized); // the first report, as it is
    track.scrollLeft = 600;
    fireEvent.scroll(track);
    scrollTo.mockClear();

    width = 300; // the sidebar opened
    act(resized);

    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 300, behavior: "instant" });
  });

  it("never autoplays for people who prefer reduced motion", () => {
    stubMotion(true);
    vi.useFakeTimers();
    render(<Carousel label="Banner" slides={slides} autoplayMs={1000} />);

    act(() => vi.advanceTimersByTime(5000));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
