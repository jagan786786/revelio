import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Account } from "@/features/account";
import { usePrivacyActions } from "@/features/settings/hooks/use-privacy-actions";

const order = vi.hoisted(() => [] as string[]);

const deleted = vi.hoisted(() => ({ clerkUser: false }));
vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ user: { delete: () => ((deleted.clerkUser = true), Promise.resolve()) } }),
  useClerk: () => ({ signOut: () => (order.push("sign-out"), Promise.resolve()) }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/providers/price-history", () => ({
  usePriceHistory: () => ({ history: [], clear: vi.fn() }),
}));
vi.mock("@/providers/quote-check-provider", () => ({
  useQuoteCheck: () => ({ quoteCheck: null, clearQuoteCheck: vi.fn() }),
}));
vi.mock("@/lib/user-storage", async (original) => ({
  ...(await original<typeof import("@/lib/user-storage")>()),
  setStorageOwner: () => order.push("wipe-browser"),
}));
vi.mock("@/services/fairquote", () => ({
  closeMyAccount: () => (order.push("close-at-api"), Promise.resolve()),
  exportMyData: () => Promise.resolve(null),
  isLiveApi: () => true,
}));

describe("usePrivacyActions", () => {
  it("closes the account at the API (soft delete + lock), never deleting the Clerk user", async () => {
    const { result } = renderHook(() => usePrivacyActions({} as Account));
    expect(result.current.canClose).toBe(true);
    await act(() => result.current.deleteAccount());
    expect(order).toEqual(["close-at-api", "wipe-browser", "sign-out"]);
    expect(deleted.clerkUser).toBe(false);
  });
});
