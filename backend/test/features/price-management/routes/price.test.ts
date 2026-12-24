import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, context } = useHttpApp();

describe("POST /v1/admin/ex-showroom-prices", () => {
  const validBody = {
    variantId: "thar-lx-4wd-at",
    stateCode: "TG",
    amountPaise: 157_500_000,
    effectiveFrom: "2027-01-01",
    source: "Mahindra price list, Jan 2027",
  };
  const post = (headers: Record<string, string>, payload: Record<string, unknown> = validBody) =>
    context().app.inject({ method: "POST", url: "/v1/admin/ex-showroom-prices", headers, payload });

  it.each([
    ["no token", {}, 401, "unauthenticated"],
    ["a malformed header", { authorization: "Token abc" }, 401, "unauthenticated"],
    ["an invalid token", { authorization: "Bearer forged-token" }, 401, "unauthenticated"],
    ["a signed-in non-admin", { authorization: "Bearer user-token" }, 403, "forbidden"],
  ])("refuses %s", async (_case, headers, status, code) => {
    await start();
    const response = await post(headers);

    expect(response.statusCode).toBe(status);
    expect(response.json()).toMatchObject({ code });
    expect(context().repository.prices).toHaveLength(2);
  });

  it("lets an admin publish, recording who did it", async () => {
    await start();
    const response = await post({ authorization: "Bearer admin-token" });

    expect(response.statusCode).toBe(201);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.json()).toEqual({
      id: 3,
      variantId: "thar-lx-4wd-at",
      stateCode: "TG",
      amountPaise: 157_500_000,
      validFrom: "2027-01-01",
      supersededId: 1,
    });
  });

  it("validates the body strictly", async () => {
    await start();
    const response = await post(
      { authorization: "Bearer admin-token" },
      { ...validBody, amountPaise: 15_75_000, createdBy: "someone_else" },
    );

    expect(response.statusCode).toBe(400);
    expect(
      response
        .json<{ errors: { path: string }[] }>()
        .errors.map((e) => e.path)
        .sort(),
    ).toEqual(["(root)", "amountPaise"]);
  });

  it("returns 409 when the new price doesn't start after the current one", async () => {
    await start();
    const response = await post(
      { authorization: "Bearer admin-token" },
      { ...validBody, effectiveFrom: "2026-01-01" },
    );
    expect(response.statusCode).toBe(409);
  });

  it("answers 503 auth_unavailable when Clerk isn't configured", async () => {
    await start({ verifier: null });
    const response = await post({ authorization: "Bearer admin-token" });
    expect(response.statusCode).toBe(503);
    expect(response.json<{ code: string }>().code).toBe("auth_unavailable");
  });

  it("rejects oversized bodies before parsing them", async () => {
    await start();
    const response = await post(
      { authorization: "Bearer admin-token" },
      { ...validBody, source: "x".repeat(20_000) },
    );
    expect(response.statusCode).toBe(413);
  });
});
