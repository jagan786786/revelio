import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../src/testing/http-app.js";

const { start, context } = useHttpApp();

describe("CORS", () => {
  it("allows the web app's origin and no other", async () => {
    await start();
    const allowed = await context().app.inject({
      method: "GET",
      url: "/v1/variants",
      headers: { origin: "https://fairquote.in" },
    });
    const other = await context().app.inject({
      method: "GET",
      url: "/v1/variants",
      headers: { origin: "https://evil.example" },
    });

    expect(allowed.headers["access-control-allow-origin"]).toBe("https://fairquote.in");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("CSRF protection", () => {
  const audit = {
    variantId: "thar-lx-4wd-at",
    pincode: "500084",
    lines: [{ code: "road_tax", amountPaise: 1_00 }],
  };

  it("refuses a write from a page on another site", async () => {
    await start();
    const response = await context().app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      headers: { origin: "https://evil.example" },
      payload: audit,
    });
    expect(response.statusCode).toBe(403);
  });

  it("accepts a write from the app's own origin, and from servers with no Origin", async () => {
    await start();
    const fromApp = await context().app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      headers: { origin: "https://fairquote.in" },
      payload: audit,
    });
    expect(fromApp.statusCode).toBe(200);
    const fromServer = await context().app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      payload: audit,
    });
    expect(fromServer.statusCode).toBe(200);
  });

  it("accepts only JSON bodies: no form posts or text/plain beacons", async () => {
    await start();
    for (const contentType of [
      "application/x-www-form-urlencoded",
      "text/plain",
      "multipart/form-data; boundary=x",
    ]) {
      const response = await context().app.inject({
        method: "POST",
        url: "/v1/quote-audits",
        headers: { "content-type": contentType },
        payload: "variantId=thar-lx-4wd-at",
      });
      expect(response.statusCode).toBe(415);
    }
  });

  it("still serves reads from any origin (they change nothing)", async () => {
    await start();
    const response = await context().app.inject({
      url: "/v1/variants",
      headers: { origin: "https://evil.example" },
    });
    expect(response.statusCode).toBe(200);
  });
});

describe("other sites can't use the API from their pages", () => {
  const variants = (headers: Record<string, string>) =>
    context().app.inject({ url: "/v1/variants", headers });

  it("refuses requests another site's page triggers (fetch, <img>, <script>, links)", async () => {
    await start();
    for (const dest of ["empty", "image", "script", "document"]) {
      const response = await variants({ "sec-fetch-site": "cross-site", "sec-fetch-dest": dest });
      expect(response.statusCode).toBe(403);
    }
    const withOrigin = await variants({
      "sec-fetch-site": "cross-site",
      origin: "https://evil.example",
    });
    expect(withOrigin.statusCode).toBe(403);
  });

  it("serves our own app, allowed origins and non-browser callers", async () => {
    await start();
    expect((await variants({ "sec-fetch-site": "same-origin" })).statusCode).toBe(200);
    expect((await variants({ "sec-fetch-site": "same-site" })).statusCode).toBe(200);
    expect(
      (await variants({ "sec-fetch-site": "cross-site", origin: "https://fairquote.in" }))
        .statusCode,
    ).toBe(200);
    expect((await variants({})).statusCode).toBe(200); // curl, servers, health checks
  });

  it("gives other origins no CORS permission to read responses", async () => {
    await start();
    const evil = await variants({ origin: "https://evil.example" });
    expect(evil.headers["access-control-allow-origin"]).toBeUndefined();
    const ours = await variants({ origin: "https://fairquote.in" });
    expect(ours.headers["access-control-allow-origin"]).toBe("https://fairquote.in");
    expect(ours.headers.vary).toMatch(/Origin/i);

    const preflight = await context().app.inject({
      method: "OPTIONS",
      url: "/v1/enquiries",
      headers: { origin: "https://evil.example", "access-control-request-method": "POST" },
    });
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("lets our app send an enquiry from its own origin (Idempotency-Key allowed)", async () => {
    await start();
    const preflight = await context().app.inject({
      method: "OPTIONS",
      url: "/v1/enquiries",
      headers: {
        origin: "https://fairquote.in",
        "access-control-request-method": "POST",
        "access-control-request-headers": "authorization,content-type,idempotency-key",
      },
    });
    expect(preflight.headers["access-control-allow-origin"]).toBe("https://fairquote.in");
    expect(String(preflight.headers["access-control-allow-headers"])).toMatch(/Idempotency-Key/i);
  });

  it("tells browsers not to embed or frame responses", async () => {
    await start();
    const response = await variants({});
    expect(response.headers["cross-origin-resource-policy"]).toBe("same-site");
    expect(response.headers["x-frame-options"]).toBe("DENY");
    expect(response.headers["content-security-policy"]).toMatch(/frame-ancestors 'none'/);
  });
});
