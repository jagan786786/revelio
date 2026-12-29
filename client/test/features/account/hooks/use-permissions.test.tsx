import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useKeepPermissionsFresh, usePermissions } from "@/features/account/hooks/use-permissions";
import { FairQuoteApiError } from "@/services/fairquote/http/request";

const auth = vi.hoisted(() => ({
  isLoaded: true,
  sessionId: "sess_1" as string | null,
  sessionClaims: { metadata: { role: "admin" } } as unknown,
}));
const query = vi.hoisted(() => ({
  data: undefined as { permissions: string[] } | undefined,
  isPending: false,
  isError: false,
  error: null as Error | null,
  refetch: vi.fn(),
}));
const asked = vi.hoisted(() => ({ options: {} as Record<string, unknown> }));

vi.mock("@clerk/nextjs", () => ({ useAuth: () => auth }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: Record<string, unknown>) => {
    asked.options = options;
    return query;
  },
}));
vi.mock("@/services/fairquote", async () => ({
  ...(await import("@/services/fairquote/http/request")),
  isRefusal: (await import("@/services/fairquote/account/account.queries")).isRefusal,
  apiMeQuery: (sessionId: string) => ({ queryKey: ["me", sessionId] }),
}));

describe("usePermissions", () => {
  beforeEach(() => {
    auth.isLoaded = true;
    auth.sessionId = "sess_1";
    auth.sessionClaims = { metadata: { role: "admin" } };
    query.data = undefined;
    query.isPending = false;
    query.isError = false;
    query.error = null;
  });

  it("trusts only what the API says this token may do", () => {
    // The token claims admin, but the API (the enforcer) says buyer: the UI follows the API.
    query.data = { permissions: ["account:read-own", "enquiries:create"] };
    const { result } = renderHook(() => usePermissions());
    expect(result.current.can("enquiries:create")).toBe(true);
    expect(result.current.can("offers:publish")).toBe(false);
  });

  it("fails closed while the API hasn't answered or can't be reached", () => {
    query.isPending = true;
    const pending = renderHook(() => usePermissions()).result.current;
    expect(pending.isLoaded).toBe(false);
    expect(pending.can("account:read-own")).toBe(false);

    query.isPending = false; // errored: no data
    expect(renderHook(() => usePermissions()).result.current.permissions).toEqual([]);
  });

  it("tells a question that got lost from a no", () => {
    query.isError = true;
    query.error = new FairQuoteApiError("Check your connection.", 0, undefined);
    const lost = renderHook(() => usePermissions()).result.current;
    expect(lost).toMatchObject({ failed: true, permissions: [] });
    lost.retry();
    expect(query.refetch).toHaveBeenCalledOnce();

    query.error = new FairQuoteApiError("No", 403, undefined);
    expect(renderHook(() => usePermissions()).result.current.failed).toBe(false);
  });

  it("takes everything away when a refresh is refused", () => {
    query.data = { permissions: ["offers:publish"] }; // from before
    for (const status of [401, 403]) {
      query.error = new FairQuoteApiError("No", status, undefined);
      expect(renderHook(() => usePermissions()).result.current.permissions).toEqual([]);
    }
  });

  it("keeps the last answer when a refresh doesn't get through", () => {
    query.data = { permissions: ["enquiries:create"] };
    query.error = new FairQuoteApiError("Check your connection.", 0, undefined);
    expect(renderHook(() => usePermissions()).result.current.can("enquiries:create")).toBe(true);
  });

  it("asks again every minute on a page that stays open, from the app's frame only", () => {
    renderHook(() => useKeepPermissionsFresh());
    expect(asked.options).toMatchObject({ enabled: true, refetchInterval: 60_000 });
    renderHook(() => usePermissions());
    expect(asked.options.refetchInterval).toBeUndefined();
  });

  it("grants nothing when signed out", () => {
    auth.sessionId = null;
    query.data = { permissions: ["offers:publish"] };
    expect(renderHook(() => usePermissions()).result.current.permissions).toEqual([]);
  });
});
