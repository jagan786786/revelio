import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useNow } from "@/hooks/use-now";

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-31T18:58:40+05:30") }));
afterEach(() => vi.useRealTimers());

it("moves on as each minute starts", () => {
  const { result, unmount } = renderHook(useNow);
  act(() => vi.advanceTimersByTime(19_000));
  expect(result.current).toEqual(new Date("2026-12-31T18:58:40+05:30"));
  act(() => vi.advanceTimersByTime(1_000));
  expect(result.current).toEqual(new Date("2026-12-31T18:59:00+05:30"));
  act(() => vi.advanceTimersByTime(60_000));
  expect(result.current).toEqual(new Date("2026-12-31T19:00:00+05:30"));
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it("is right at once for whoever comes back to the page", () => {
  const { result } = renderHook(useNow);
  // The clock went on while the page slept, without its timers.
  vi.setSystemTime(new Date("2026-12-31T21:15:30+05:30"));
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(result.current).toEqual(new Date("2026-12-31T21:15:30+05:30"));
  expect(vi.getTimerCount()).toBe(1);
});
