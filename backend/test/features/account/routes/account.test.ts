import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, context } = useHttpApp();

describe("GET /v1/me", () => {
  it("returns the signed-in caller and is never cached", async () => {
    await start();
    const response = await context().app.inject({
      method: "GET",
      url: "/v1/me",
      headers: { authorization: "Bearer user-token" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      userId: "user_buyer",
      role: "user",
      sessionId: "sess_buyer",
      permissions: [
        "account:read-own",
        "account:delete-own",
        "enquiries:create",
        "enquiries:read-own",
        "price-checks:own",
        "saved-quotes:own",
        "price-reports:own",
        "purchase-reports:own",
        "wishlist:own",
        "notifications:own",
        "quote-requests:own",
        "test-drives:own",
        "dealers:apply",
        "dealer:work",
        "dealer:team",
        "inventory:write",
        "quote-requests:respond",
        "leads:handle",
        "test-drives:manage",
      ],
    });
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it.each([
    ["no token", undefined],
    ["a malformed header", "Token user-token"],
    ["an invalid token", "Bearer forged"],
  ])("answers 401 problem+json for %s", async (_case, authorization) => {
    await start();
    const response = await context().app.inject({
      method: "GET",
      url: "/v1/me",
      headers: authorization ? { authorization } : {},
    });

    expect(response.statusCode).toBe(401);
    expect(response.headers["content-type"]).toContain("application/problem+json");
    expect(response.json()).toMatchObject({ code: "unauthenticated" });
  });

  it("says sign-in isn't configured when the server has no Clerk keys", async () => {
    await start({ verifier: null });
    const response = await context().app.inject({ method: "GET", url: "/v1/me" });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: "auth_unavailable" });
  });
});
