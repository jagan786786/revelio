import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { usePermissions } from "@/features/account/hooks/use-permissions";

const auth = vi.hoisted(() => ({
  isLoaded: true,
  sessionId: "sess_1" as string | null,
  sessionClaims: { metadata: { role: "admin" } } as unknown,
}));
const query = vi.hoisted(() => ({
  data: undefined as { permissions: string[] } | undefined,
  isPending: false,
}));
const live = vi.hoisted(() => ({ value: true }));

vi.mock("@clerk/nextjs", () => ({ useAuth: () => auth }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => query }));
vi.mock("@/services/fairquote", () => ({
  apiMeQuery: (sessionId: string) => ({ queryKey: ["me", sessionId] }),
  isLiveApi: () => live.value,
}));

describe("usePermissions", () => {
  beforeEach(() => {
    auth.isLoaded = true;
    auth.sessionId = "sess_1";
    auth.sessionClaims = { metadata: { role: "admin" } };
    query.data = undefined;
    query.isPending = false;
    live.value = true;
  });

  it("with a live API, trusts only what the API says this token may do", () => {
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

  it("grants nothing when signed out", () => {
    auth.sessionId = null;
    query.data = { permissions: ["offers:publish"] };
    expect(renderHook(() => usePermissions()).result.current.permissions).toEqual([]);
  });

  it("in demo mode, follows the role in the session token", () => {
    live.value = false;
    expect(renderHook(() => usePermissions()).result.current.can("offers:publish")).toBe(true);
    auth.sessionClaims = { metadata: {} };
    expect(renderHook(() => usePermissions()).result.current.can("offers:publish")).toBe(false);
  });
});
