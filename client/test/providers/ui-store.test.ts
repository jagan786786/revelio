import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The store keeps the choice in a module variable, so each test needs a fresh copy. */
async function freshStore() {
  vi.resetModules();
  return import("@/providers/ui-store");
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useSidebarCollapsed", () => {
  it("starts with the sidebar open", async () => {
    const { useSidebarCollapsed } = await freshStore();

    expect(renderHook(() => useSidebarCollapsed()).result.current).toBe(false);
  });

  it("remembers a sidebar collapsed on an earlier visit", async () => {
    window.localStorage.setItem("fairquote:sidebar-collapsed", "1");
    const { useSidebarCollapsed } = await freshStore();

    expect(renderHook(() => useSidebarCollapsed()).result.current).toBe(true);
  });

  it("tells every screen that is watching when the choice changes", async () => {
    const { setSidebarCollapsed, useSidebarCollapsed } = await freshStore();
    const { result } = renderHook(() => useSidebarCollapsed());

    act(() => {
      setSidebarCollapsed(true);
    });

    expect(result.current).toBe(true);
  });

  it("keeps the choice for the next visit", async () => {
    const { setSidebarCollapsed } = await freshStore();

    setSidebarCollapsed(true);
    expect(window.localStorage.getItem("fairquote:sidebar-collapsed")).toBe("1");

    setSidebarCollapsed(false);
    expect(window.localStorage.getItem("fairquote:sidebar-collapsed")).toBe("0");
  });

  it("opens the sidebar again", async () => {
    window.localStorage.setItem("fairquote:sidebar-collapsed", "1");
    const { setSidebarCollapsed, useSidebarCollapsed } = await freshStore();
    const { result } = renderHook(() => useSidebarCollapsed());

    act(() => {
      setSidebarCollapsed(false);
    });

    expect(result.current).toBe(false);
  });

  it("still works when the browser refuses storage, for this visit", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage disabled");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage disabled");
    });
    const { setSidebarCollapsed, useSidebarCollapsed } = await freshStore();
    const { result } = renderHook(() => useSidebarCollapsed());

    expect(result.current).toBe(false);
    act(() => {
      setSidebarCollapsed(true);
    });
    expect(result.current).toBe(true);
  });
});
