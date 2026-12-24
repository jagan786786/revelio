import { jsonResponse } from "@/services/fairquote/http/testing/fetch";
import { createLiveApi } from "@/services/fairquote/live-api";
import { describe, expect, it, vi } from "vitest";

describe("account session", () => {
  it("asks the API who the caller is", async () => {
    const me = { userId: "user_1", role: "user", sessionId: "sess_1" };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(me));
    const api = createLiveApi("https://api.test", fetchMock, () => Promise.resolve("tok_123"));

    await expect(api.getMe()).resolves.toEqual(me);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.test/v1/me");
  });

  it("shows the API's message when it rejects the session", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          status: 401,
          code: "unauthenticated",
          detail: "Your session is invalid or has expired.",
        },
        401,
      ),
    );
    const api = createLiveApi("https://api.test", fetchMock, () => Promise.resolve("old"));

    await expect(api.getMe()).rejects.toMatchObject({
      status: 401,
      message: "Your session is invalid or has expired.",
    });
  });
});

it("handles 204 No Content (clearing history, erasing data)", async () => {
  const calls: RequestInit[] = [];
  const fetchImpl = (_url: string | URL | Request, init?: RequestInit) => {
    calls.push(init ?? {});
    return Promise.resolve(new Response(null, { status: 204 }));
  };
  const api = createLiveApi("https://api.test", fetchImpl);
  await expect(api.clearPriceChecks()).resolves.toBeUndefined();
  expect(calls[0]?.method).toBe("DELETE");
  await api.closeMyAccount();
  expect(calls[1]?.method).toBe("DELETE");
});
