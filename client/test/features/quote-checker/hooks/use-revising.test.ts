import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { useRevising } from "@/features/quote-checker/hooks/use-revising";
import type { SavedQuote } from "@/services/fairquote";

const version = (currentVersion: number, id = "q1") => ({ id, currentVersion }) as SavedQuote;
const setUp = () => {
  const open = vi.fn();
  const { result } = renderHook(() => useRevising(open));
  act(() => result.current.loaded(version(1)));
  return { open, result };
};

it("opens a quote once: a newer version found later is reported, not opened", () => {
  const { open, result } = setUp();
  expect(open).toHaveBeenCalledTimes(1);
  act(() => result.current.loaded(version(1))); // asked for again, nothing new
  expect(result.current.newer).toBeNull();
  act(() => result.current.loaded(version(2)));
  expect(open).toHaveBeenCalledTimes(1);
  expect(result.current.newer?.currentVersion).toBe(2);
  expect(result.current.base?.currentVersion).toBe(1);
});

it("keeping mine puts the draft on top of the newer one, without opening it", () => {
  const { open, result } = setUp();
  act(() => result.current.loaded(version(2)));
  act(() => result.current.keepMine());
  expect(open).toHaveBeenCalledTimes(1);
  expect(result.current.newer).toBeNull();
  expect(result.current.base?.currentVersion).toBe(2);
});

it("replaces the draft only when asked to, or for another quote", () => {
  const { open, result } = setUp();
  act(() => result.current.loaded(version(2)));
  act(() => result.current.openNewer());
  expect(open).toHaveBeenLastCalledWith(version(2));
  act(() => result.current.loaded(version(1, "q2")));
  expect(open).toHaveBeenLastCalledWith(version(1, "q2"));
});

it("a version saved here is not news", () => {
  const { result } = setUp();
  act(() => result.current.saved(version(2)));
  act(() => result.current.loaded(version(2)));
  expect(result.current.newer).toBeNull();
});
