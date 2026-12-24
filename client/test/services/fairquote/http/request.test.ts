import { describe, expect, it, vi } from "vitest";
import { createRequest } from "@/services/fairquote/http/request";
import { jsonResponse } from "@/services/fairquote/http/testing/fetch";

describe("session tokens", () => {
  it("sends the signed-in buyer's token as a bearer header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}));
    await createRequest("https://api.test", fetchMock, () => Promise.resolve("tok_123"))(
      "/v1/test",
    );

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).toMatchObject({ authorization: "Bearer tok_123" });
  });

  it("sends no authorization header when signed out", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}));
    await createRequest("https://api.test", fetchMock, () => Promise.resolve(null))("/v1/test");

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).not.toHaveProperty("authorization");
  });
});

describe("request errors", () => {
  it("hides server error details behind a generic message", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ status: 500, detail: "pg: connection refused" }, 500));

    await expect(createRequest("https://api.test", fetchMock)("/v1/test")).rejects.toMatchObject({
      message: "Something went wrong on our side. Please try again.",
    });
  });

  it("explains a network failure", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(createRequest("https://api.test", fetchMock)("/v1/test")).rejects.toMatchObject({
      status: 0,
      message: expect.stringContaining("couldn’t reach"),
    });
  });
});
