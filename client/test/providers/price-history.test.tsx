import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { resetStorageOwnerForTests, setStorageOwner } from "@/lib/user-storage";
import { calculateFairPrice, type SavedPriceCheck } from "@/services/fairquote";
import { usePriceHistory, useRecordPriceCheck } from "@/providers/price-history";
import { resetWorkspaceCache } from "@/providers/workspace-store";

const api = vi.hoisted(() => ({
  live: false,
  saved: [] as SavedPriceCheck[],
  server: [] as SavedPriceCheck[],
  cleared: 0,
}));

vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ sessionId: "sess_1" }) }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<typeof import("@/services/fairquote")>()),
  isLiveApi: () => api.live,
  priceChecksQuery: (sessionId: string) => ({
    queryKey: ["price-checks", sessionId],
    queryFn: () => Promise.resolve(api.server),
  }),
  savePriceCheck: (check: SavedPriceCheck) => {
    api.saved.push(check);
    return Promise.resolve();
  },
  clearPriceChecks: () => {
    api.cleared += 1;
    return Promise.resolve();
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

describe("price history", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageOwnerForTests();
    resetWorkspaceCache();
    setStorageOwner("user_1");
    Object.assign(api, { live: false, saved: [], server: [], cleared: 0 });
  });

  it("demo: keeps checks in this browser", () => {
    const { result } = renderHook(
      () => ({ history: usePriceHistory(), record: useRecordPriceCheck() }),
      { wrapper },
    );
    act(() => result.current.record(calculateFairPrice()));
    expect(result.current.history.history).toHaveLength(1);
    expect(api.saved).toHaveLength(0);
  });

  it("live: saves each check on the server and shows the server's history", async () => {
    api.live = true;
    api.server = [
      {
        id: "a",
        variantId: "thar-lx-4wd-at",
        variantName: "Mahindra Thar",
        pincode: "500084",
        ownerType: "individual",
        payment: "loan",
        fairLow: 1,
        fairHigh: 2,
        checkedAt: "2026-12-22T10:00:00Z",
      },
    ];
    const { result } = renderHook(
      () => ({ history: usePriceHistory(), record: useRecordPriceCheck() }),
      { wrapper },
    );
    act(() => result.current.record(calculateFairPrice()));
    await waitFor(() => expect(api.saved).toHaveLength(1));
    await waitFor(() => expect(result.current.history.history.map((c) => c.id)).toEqual(["a"]));

    await act(() => result.current.history.clear());
    expect(api.cleared).toBe(1);
  });
});
