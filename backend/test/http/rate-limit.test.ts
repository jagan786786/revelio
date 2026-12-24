import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../src/testing/http-app.js";

const { start, context } = useHttpApp();

describe("rate limiting", () => {
  it("returns 429 with Retry-After once a client goes over the limit", async () => {
    await start({}, { rateLimitPerMinute: 2 });
    for (let i = 0; i < 2; i++) {
      expect((await context().app.inject({ method: "GET", url: "/v1/variants" })).statusCode).toBe(
        200,
      );
    }
    const limited = await context().app.inject({ method: "GET", url: "/v1/variants" });

    expect(limited.statusCode).toBe(429);
    expect(limited.headers["retry-after"]).toEqual(expect.any(String));
    expect(limited.json()).toMatchObject({ code: "rate_limited" });
  });

  it("ignores a spoofed X-Forwarded-For when not behind a proxy", async () => {
    await start({}, { rateLimitPerMinute: 2 });
    const statuses = [];
    for (const ip of ["1.1.1.1", "2.2.2.2", "3.3.3.3"]) {
      const response = await context().app.inject({
        method: "GET",
        url: "/v1/variants",
        headers: { "x-forwarded-for": ip },
      });
      statuses.push(response.statusCode);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });

  it("limits each real client separately behind a trusted proxy", async () => {
    await start({}, { rateLimitPerMinute: 1, trustedProxyHops: 1 });
    const statuses = [];
    for (const ip of ["1.1.1.1", "2.2.2.2", "1.1.1.1"]) {
      const response = await context().app.inject({
        method: "GET",
        url: "/v1/variants",
        headers: { "x-forwarded-for": ip },
      });
      statuses.push(response.statusCode);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });

  const as = (token: string, url = "/v1/variants") =>
    context().app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });

  it("counts signed-in buyers separately, even behind one IP address", async () => {
    await start({}, { rateLimitPerMinute: 2 });
    const statuses = [];
    for (const token of ["user-token", "user-token", "user-token", "other-token"]) {
      statuses.push((await as(token)).statusCode);
    }
    expect(statuses).toEqual([200, 200, 429, 200]);
  });

  it("counts limits set on a route per buyer too", async () => {
    await start();
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await as("user-token", "/v1/me/data")).statusCode);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect((await as("other-token", "/v1/me/data")).statusCode).toBe(200);
  });

  it("gives a made-up token no allowance of its own, and still serves public pages", async () => {
    await start({}, { rateLimitPerMinute: 2 });
    const statuses = [];
    for (const token of ["forged-1", "forged-2", "forged-3"]) {
      statuses.push((await as(token)).statusCode);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });

  it("caps one IP address in total, before sign-in is checked", async () => {
    await start({}, { rateLimitPerIpPerMinute: 2 });
    const statuses = [];
    for (const token of ["user-token", "forged-1", "other-token"]) {
      statuses.push((await as(token, "/v1/me")).statusCode);
    }
    expect(statuses).toEqual([200, 401, 429]);
    const limited = await as("other-token", "/v1/me");
    expect(limited.headers["retry-after"]).toEqual(expect.any(String));
    expect(limited.json()).toMatchObject({ code: "rate_limited" });
  });

  it("never limits the health probes", async () => {
    await start({}, { rateLimitPerMinute: 1, rateLimitPerIpPerMinute: 1 });
    for (let i = 0; i < 3; i++) {
      expect((await context().app.inject({ method: "GET", url: "/healthz" })).statusCode).toBe(200);
    }
  });
});
