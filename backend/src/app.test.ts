import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import type { AppDependencies } from "./app.js";
import type { InMemoryFairPriceRepository } from "./features/fair-price/testing/in-memory-repository.js";
import type { InMemoryShowroomRepository } from "./features/showrooms/testing/in-memory-showroom-repository.js";
import { createTestApp } from "./testing/test-app.js";

let app: FastifyInstance;
let repository: InMemoryFairPriceRepository;
let showrooms: InMemoryShowroomRepository;

/** 11:30 in India: well inside the day. */
const MORNING = new Date("2026-12-11T06:00:00Z");

async function start(
  overrides: Partial<AppDependencies> = {},
  config: Partial<AppDependencies["config"]> = {},
  now = MORNING,
) {
  ({ app, repository, showrooms } = await createTestApp(overrides, config, now));
  return app;
}

afterEach(async () => {
  await app.close();
});

const fairPriceUrl = "/v1/fair-price?variantId=thar-lx-4wd-at&pincode=500084";

describe("GET /v1/fair-price", () => {
  it("returns the breakdown in paise with cache and security headers", async () => {
    await start();
    const response = await app.inject({ method: "GET", url: fairPriceUrl });

    expect(response.statusCode).toBe(200);
    const body = response.json<Record<string, unknown>>();
    expect(body).toMatchObject({
      asOf: "2026-12-11",
      ownerType: "individual",
      paymentMode: "cash",
      currency: "INR",
      fixed: { totalPaise: 182_165_000 },
      insurance: { lowPaise: 3_797_300, highPaise: 4_407_300 },
      onRoad: { lowPaise: 185_962_300, highPaise: 186_572_300 },
      variant: { displayName: "Mahindra Thar LX 4WD AT" },
      location: { rtoCode: "TG-07", stateName: "Telangana" },
    });
    expect(response.headers["cache-control"]).toBe("public, max-age=300");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(response.headers["x-request-id"]).toEqual(expect.any(String));
  });

  it("caches today's price only until midnight in India", async () => {
    // 23:58 in India: two minutes of "today" left.
    await start({}, {}, new Date("2026-12-11T18:28:00Z"));
    const response = await app.inject({ method: "GET", url: fairPriceUrl });

    expect(response.json<{ asOf: string }>().asOf).toBe("2026-12-11");
    expect(response.headers["cache-control"]).toBe("public, max-age=120");
  });

  it("caches a dated price normally, because it can't go stale overnight", async () => {
    await start({}, {}, new Date("2026-12-11T18:28:00Z"));
    const response = await app.inject({ method: "GET", url: `${fairPriceUrl}&asOf=2026-12-11` });

    expect(response.headers["cache-control"]).toBe(
      "public, max-age=300, stale-while-revalidate=60",
    );
  });

  it("returns 400 with every invalid field listed", async () => {
    await start();
    const response = await app.inject({
      method: "GET",
      url: "/v1/fair-price?variantId=Thar!&pincode=12345&ownerType=trust&asOf=11-12-2026",
    });

    expect(response.statusCode).toBe(400);
    expect(response.headers["content-type"]).toBe("application/problem+json; charset=utf-8");
    const body = response.json<{ code: string; errors: { path: string }[] }>();
    expect(body.code).toBe("invalid_request");
    expect(body.errors.map((error) => error.path).sort()).toEqual([
      "asOf",
      "ownerType",
      "pincode",
      "variantId",
    ]);
  });

  it("rejects unknown query parameters instead of ignoring them", async () => {
    await start();
    const response = await app.inject({ method: "GET", url: `${fairPriceUrl}&owner=company` });
    expect(response.statusCode).toBe(400);
  });

  it.each([
    [
      "an unknown variant",
      "/v1/fair-price?variantId=no-such-car&pincode=500084",
      404,
      "variant_not_found",
    ],
    [
      "a pincode we don't cover",
      "/v1/fair-price?variantId=thar-lx-4wd-at&pincode=110001",
      404,
      "pincode_not_served",
    ],
    [
      "a buyer our rules don't cover",
      `${fairPriceUrl}&ownerType=company`,
      422,
      "rule_not_available",
    ],
  ])("explains %s", async (_case, url, status, code) => {
    await start();
    const response = await app.inject({ method: "GET", url });

    expect(response.statusCode).toBe(status);
    const body = response.json<{ status: number; code: string; requestId: string }>();
    expect(body).toMatchObject({ status, code });
    expect(body.requestId).toBe(response.headers["x-request-id"]);
  });

  it("never leaks the message of an unexpected error", async () => {
    await start();
    repository.findLocation = () =>
      Promise.reject(new Error('relation "secret_table" does not exist'));
    const response = await app.inject({ method: "GET", url: fairPriceUrl });

    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain("secret_table");
    expect(response.json()).toMatchObject({ code: "internal_error" });
  });
});

it("GET /v1/variants lists the catalogue", async () => {
  await start();
  const response = await app.inject({ method: "GET", url: "/v1/variants" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    data: [
      expect.objectContaining({ id: "thar-lx-4wd-at", fuel: "diesel" }),
      expect.objectContaining({ id: "nexon-ev-creative-45", fuel: "electric" }),
    ],
  });
});

describe("rate limiting", () => {
  it("returns 429 with Retry-After once a client goes over the limit", async () => {
    await start({}, { rateLimitPerMinute: 2 });
    for (let i = 0; i < 2; i++) {
      expect((await app.inject({ method: "GET", url: "/v1/variants" })).statusCode).toBe(200);
    }
    const limited = await app.inject({ method: "GET", url: "/v1/variants" });

    expect(limited.statusCode).toBe(429);
    expect(limited.headers["retry-after"]).toEqual(expect.any(String));
    expect(limited.json()).toMatchObject({ code: "rate_limited" });
  });

  it("ignores a spoofed X-Forwarded-For when not behind a proxy", async () => {
    await start({}, { rateLimitPerMinute: 2 });
    const statuses = [];
    for (const ip of ["1.1.1.1", "2.2.2.2", "3.3.3.3"]) {
      const response = await app.inject({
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
      const response = await app.inject({
        method: "GET",
        url: "/v1/variants",
        headers: { "x-forwarded-for": ip },
      });
      statuses.push(response.statusCode);
    }
    expect(statuses).toEqual([200, 200, 429]);
  });

  const as = (token: string, url = "/v1/variants") =>
    app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });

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
      expect((await app.inject({ method: "GET", url: "/healthz" })).statusCode).toBe(200);
    }
  });
});

describe("CORS", () => {
  it("allows the web app's origin and no other", async () => {
    await start();
    const allowed = await app.inject({
      method: "GET",
      url: "/v1/variants",
      headers: { origin: "https://fairquote.in" },
    });
    const other = await app.inject({
      method: "GET",
      url: "/v1/variants",
      headers: { origin: "https://evil.example" },
    });

    expect(allowed.headers["access-control-allow-origin"]).toBe("https://fairquote.in");
    expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("POST /v1/admin/ex-showroom-prices", () => {
  const validBody = {
    variantId: "thar-lx-4wd-at",
    stateCode: "TG",
    amountPaise: 157_500_000,
    effectiveFrom: "2027-01-01",
    source: "Mahindra price list, Jan 2027",
  };
  const post = (headers: Record<string, string>, payload: Record<string, unknown> = validBody) =>
    app.inject({ method: "POST", url: "/v1/admin/ex-showroom-prices", headers, payload });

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
    expect(repository.prices).toHaveLength(2);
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

describe("GET /v1/me", () => {
  it("returns the signed-in caller and is never cached", async () => {
    await start();
    const response = await app.inject({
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
        "notifications:own",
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
    const response = await app.inject({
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
    const response = await app.inject({ method: "GET", url: "/v1/me" });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: "auth_unavailable" });
  });
});

describe("operations", () => {
  it("keeps a valid incoming request id so logs join up", async () => {
    await start();
    const response = await app.inject({
      method: "GET",
      url: "/healthz",
      headers: { "x-request-id": "edge-1234abcd" },
    });
    expect(response.headers["x-request-id"]).toBe("edge-1234abcd");
  });

  it("reports not ready when the database is down", async () => {
    await start({ checkDatabase: () => Promise.reject(new Error("ECONNREFUSED")) });
    const response = await app.inject({ method: "GET", url: "/readyz" });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: "not_ready" });
  });

  it("answers unknown routes with a problem, not an HTML page", async () => {
    await start();
    const response = await app.inject({ method: "GET", url: "/wp-admin" });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ code: "route_not_found" });
  });
});

describe("POST /v1/quote-audits", () => {
  const quote = {
    variantId: "thar-lx-4wd-at",
    pincode: "500084",
    asOf: "2026-12-11",
    lines: [
      { code: "road_tax", amountPaise: 999_999_00 },
      { code: "insurance", amountPaise: 1_00 },
      { code: "accessories", amountPaise: 25_000_00 },
    ],
  };

  it("audits each line against the fair price", async () => {
    await start();
    const fair = await app.inject({
      url: "/v1/fair-price?variantId=thar-lx-4wd-at&pincode=500084&asOf=2026-12-11",
    });
    const roadTax =
      fair
        .json<{ fixed: { lines: { component: string; amountPaise: number }[] } }>()
        .fixed.lines.find((line) => line.component === "road_tax")?.amountPaise ?? -1;

    const response = await app.inject({ method: "POST", url: "/v1/quote-audits", payload: quote });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const body = response.json<{
      lines: { code: string; verdict: string; fairAmountPaise: number; overchargePaise: number }[];
      totals: { overchargePaise: number };
      fairPrice: object;
    }>();
    // The very fair price the lines were checked against, whole: a screen never mixes two.
    expect(body.fairPrice).toEqual(fair.json());
    expect(body.lines.map((line) => [line.code, line.verdict])).toEqual([
      ["road_tax", "overcharged"],
      ["insurance", "fair"],
      ["accessories", "refusable"],
    ]);
    expect(body.lines[0]?.fairAmountPaise).toBe(roadTax);
    expect(body.totals.overchargePaise).toBe(999_999_00 - roadTax + 25_000_00);
  });

  it("rejects a repeated line code", async () => {
    await start();
    const response = await app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      payload: { ...quote, lines: [quote.lines[0], quote.lines[0]] },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ code: string }>().code).toBe("invalid_request");
  });

  it("answers 404 for a car we can't price", async () => {
    await start();
    const response = await app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      payload: { ...quote, variantId: "no-such-car" },
    });
    expect(response.statusCode).toBe(404);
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
    const response = await app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      headers: { origin: "https://evil.example" },
      payload: audit,
    });
    expect(response.statusCode).toBe(403);
  });

  it("accepts a write from the app's own origin, and from servers with no Origin", async () => {
    await start();
    const fromApp = await app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      headers: { origin: "https://fairquote.in" },
      payload: audit,
    });
    expect(fromApp.statusCode).toBe(200);
    const fromServer = await app.inject({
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
      const response = await app.inject({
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
    const response = await app.inject({
      url: "/v1/variants",
      headers: { origin: "https://evil.example" },
    });
    expect(response.statusCode).toBe(200);
  });
});

describe("GET /v1/showrooms", () => {
  it("ranks nearby showrooms with prices, reasons and contacts", async () => {
    await start();
    const response = await app.inject({
      url: "/v1/showrooms?variantId=thar-lx-4wd-at&pincode=500084&radiusKm=20",
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toMatch(/^public, max-age=\d+$/);
    const body = response.json<{
      sort: string;
      fair: { onRoadLowPaise: number };
      showrooms: {
        rank: number;
        badges: string[];
        showroom: { id: string; contact: { phone: string } };
        pricing: { payablePaise: number; valuePricePaise: number };
        reasons: { tone: string; text: string }[];
      }[];
    }>();
    expect(body.sort).toBe("value");
    expect(body.showrooms.map((s) => s.showroom.id)).toEqual([
      "value-motors",
      "cheap-motors",
      "near-motors",
    ]);
    expect(body.showrooms[0]?.badges).toContain("best_value");
    expect(body.showrooms[0]?.showroom.contact.phone).toMatch(/^\+91/);
    expect(body.showrooms[0]?.reasons.length).toBeGreaterThan(0);
    expect(body.fair.onRoadLowPaise).toBeGreaterThan(0);
  });

  it("rejects a bad radius or sort", async () => {
    await start();
    for (const query of ["radiusKm=500", "sort=cheapest"]) {
      const response = await app.inject({
        url: `/v1/showrooms?variantId=thar-lx-4wd-at&pincode=500084&${query}`,
      });
      expect(response.statusCode).toBe(400);
    }
  });

  it("shows one showroom with its contact and offers, or 404s", async () => {
    await start();
    const found = await app.inject({ url: "/v1/showrooms/near-motors" });
    expect(found.statusCode).toBe(200);
    expect(found.json<{ offers: unknown[] }>().offers).toHaveLength(1);
    expect((await app.inject({ url: "/v1/showrooms/nope" })).statusCode).toBe(404);
  });
});

describe("POST /v1/admin/showroom-offers", () => {
  const offer = {
    showroomId: "near-motors",
    variantId: "thar-lx-4wd-at",
    effectiveFrom: "2026-12-20",
    source: "dealer_quote",
    collectedOn: "2026-12-11",
    charges: [
      { code: "ex_showroom", amountPaise: 15_25_000_00 },
      { code: "road_tax", amountPaise: 2_74_500_00 },
      { code: "registration", amountPaise: 600_00 },
      { code: "insurance", amountPaise: 42_000_00 },
    ],
    benefits: [{ kind: "free_service", description: "2 free services", valuePaise: 6_000_00 }],
  };
  const post = (token: string | null, payload: unknown = offer) =>
    app.inject({
      method: "POST",
      url: "/v1/admin/showroom-offers",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      payload: payload as Record<string, unknown>,
    });

  it("is for admins only", async () => {
    await start();
    expect((await post(null)).statusCode).toBe(401);
    expect((await post("user-token")).statusCode).toBe(403);
  });

  it("publishes a new offer and closes the current one", async () => {
    await start();
    const response = await post("admin-token");
    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ id: expect.any(Number) as number, supersededId: 1 });
    expect(showrooms.offers.find((o) => o.id === 1)?.validUntil).toBe("2026-12-20");
  });

  it("refuses an offer that doesn't start after the current one, and a quote missing core charges", async () => {
    await start();
    expect((await post("admin-token", { ...offer, effectiveFrom: "2026-11-01" })).statusCode).toBe(
      409,
    );
    expect(
      (
        await post("admin-token", {
          ...offer,
          charges: offer.charges.filter((charge) => charge.code !== "road_tax"),
        })
      ).statusCode,
    ).toBe(400);
  });
});

describe("enquiries", () => {
  const enquiry = {
    showroomId: "near-motors",
    variantId: "thar-lx-4wd-at",
    buyerName: "Sai Krishna",
    phone: "98490 12345",
    preferredContact: "whatsapp",
    consent: true,
  };
  const send = (headers: Record<string, string>, payload: unknown = enquiry) =>
    app.inject({
      method: "POST",
      url: "/v1/enquiries",
      headers,
      payload: payload as Record<string, unknown>,
    });
  const signedIn = { authorization: "Bearer user-token", "idempotency-key": "click-0001-abcd" };

  it("needs a signed-in buyer and an Idempotency-Key", async () => {
    await start();
    expect((await send({ "idempotency-key": "click-0001-abcd" })).statusCode).toBe(401);
    expect((await send({ authorization: "Bearer user-token" })).statusCode).toBe(400);
  });

  it("stores the enquiry and returns contact links; a retry returns the same one", async () => {
    await start();
    const first = await send(signedIn);
    expect(first.statusCode).toBe(201);
    const body = first.json<{
      enquiry: { id: string; phone: string };
      contactLinks: { call: string; whatsapp: string | null; email: string | null };
    }>();
    expect(body.enquiry.phone).toBe("+919849012345"); // normalised
    expect(body.contactLinks.call).toBe("tel:+914023456700");
    expect(body.contactLinks.whatsapp).toMatch(
      /^https:\/\/wa\.me\/919849012301\?text=Hi%20Near%20Motors/,
    );
    expect(body.contactLinks.email).toBeNull();

    const retry = await send(signedIn);
    expect(retry.statusCode).toBe(200);
    expect(retry.json<{ enquiry: { id: string } }>().enquiry.id).toBe(body.enquiry.id);

    const reused = await send(signedIn, { ...enquiry, buyerName: "Someone Else" });
    expect(reused.statusCode).toBe(422);
  });

  it("lists only my enquiries, privately", async () => {
    await start();
    await send(signedIn);
    await send({ authorization: "Bearer admin-token", "idempotency-key": "click-0002-abcd" });
    const mine = await app.inject({
      url: "/v1/enquiries",
      headers: { authorization: "Bearer user-token" },
    });
    expect(mine.statusCode).toBe(200);
    expect(mine.headers["cache-control"]).toBe("private, no-store");
    const data = mine.json<{ data: { showroomName: string; variantName: string }[] }>().data;
    expect(data).toHaveLength(1);
    expect(data[0]?.showroomName).toMatch(/\S/);
    expect(data[0]?.variantName).toMatch(/\S/);
  });

  it("refuses an enquiry sent from another site's page (CSRF)", async () => {
    await start();
    const response = await send({ ...signedIn, origin: "https://evil.example" });
    expect(response.statusCode).toBe(403);
  });

  it("rejects an invalid phone number", async () => {
    await start();
    expect((await send(signedIn, { ...enquiry, phone: "12345" })).statusCode).toBe(400);
  });
});

describe("enquiries without sign-in configured", () => {
  it("answers 503 auth_unavailable, not 404", async () => {
    await start({ verifier: null });
    const response = await app.inject({ method: "POST", url: "/v1/enquiries", payload: {} });
    expect(response.statusCode).toBe(503);
    expect(response.json<{ code: string }>().code).toBe("auth_unavailable");
  });
});

describe("role-based access, endpoint by endpoint", () => {
  // Every protected endpoint, and the lowest role that may call it.
  const protectedEndpoints = [
    { method: "GET", url: "/v1/me", role: "user" },
    { method: "GET", url: "/v1/enquiries", role: "user" },
    { method: "POST", url: "/v1/enquiries", role: "user" },
    { method: "POST", url: "/v1/admin/ex-showroom-prices", role: "admin" },
    { method: "POST", url: "/v1/admin/showroom-offers", role: "admin" },
    { method: "GET", url: "/v1/admin/showrooms", role: "admin" },
    { method: "POST", url: "/v1/admin/showrooms", role: "admin" },
    { method: "PUT", url: "/v1/admin/showrooms/near-motors", role: "admin" },
    { method: "POST", url: "/v1/admin/variants", role: "admin" },
    { method: "GET", url: "/v1/admin/enquiries", role: "admin" },
    {
      method: "PATCH",
      url: `/v1/admin/enquiries/${"0".repeat(8)}-0000-4000-8000-${"0".repeat(12)}`,
      role: "admin",
    },
    { method: "GET", url: "/v1/me/data", role: "user" },
    { method: "DELETE", url: "/v1/me", role: "user" },
    { method: "PUT", url: "/v1/price-checks", role: "user" },
    { method: "GET", url: "/v1/price-checks", role: "user" },
    { method: "DELETE", url: "/v1/price-checks", role: "user" },
    { method: "GET", url: "/v1/notifications", role: "user" },
    { method: "POST", url: "/v1/notifications/read", role: "user" },
    { method: "GET", url: "/v1/me/notification-preferences", role: "user" },
    { method: "PUT", url: "/v1/me/notification-preferences", role: "user" },
  ] as const;
  const call = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, token?: string) =>
    app.inject({
      method,
      url,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ...(["POST", "PUT", "PATCH"].includes(method) ? { payload: {} } : {}),
    });

  it.each(protectedEndpoints)("$method $url needs a session (401)", async ({ method, url }) => {
    await start();
    expect((await call(method, url)).statusCode).toBe(401);
    expect((await call(method, url, "forged-token")).statusCode).toBe(401);
  });

  it.each(protectedEndpoints)(
    "$method $url: buyers allowed only on their own resources",
    async ({ method, url, role }) => {
      await start();
      const asBuyer = (await call(method, url, "user-token")).statusCode;
      if (role === "admin") expect(asBuyer).toBe(403);
      else expect([401, 403]).not.toContain(asBuyer);
    },
  );

  it.each(protectedEndpoints)("$method $url: admins allowed", async ({ method, url }) => {
    await start();
    expect([401, 403]).not.toContain((await call(method, url, "admin-token")).statusCode);
  });
});

describe("admin endpoints limited to the admin network", () => {
  const offer = {
    showroomId: "near-motors",
    variantId: "thar-lx-4wd-at",
    effectiveFrom: "2026-12-20",
    source: "dealer_quote",
    collectedOn: "2026-12-11",
    charges: [
      { code: "ex_showroom", amountPaise: 15_25_000_00 },
      { code: "road_tax", amountPaise: 2_74_500_00 },
      { code: "registration", amountPaise: 600_00 },
      { code: "insurance", amountPaise: 42_000_00 },
    ],
  };
  const publish = (remoteAddress: string) =>
    app.inject({
      method: "POST",
      url: "/v1/admin/showroom-offers",
      remoteAddress,
      headers: { authorization: "Bearer admin-token" },
      payload: offer,
    });

  it("refuses an admin outside the allowed networks, even with a valid session", async () => {
    await start({}, { adminAllowedCidrs: ["10.0.0.0/8", "2001:db8::/32"] });
    const outside = await publish("203.0.113.7");
    expect(outside.statusCode).toBe(403);
    expect(outside.json<{ detail: string }>().detail).toMatch(/admin network/);
  });

  it("allows an admin inside them (IPv4, IPv6 and IPv4-mapped IPv6)", async () => {
    await start({}, { adminAllowedCidrs: ["10.0.0.0/8", "2001:db8::/32"] });
    expect((await publish("10.1.2.3")).statusCode).toBe(201);
    await start({}, { adminAllowedCidrs: ["10.0.0.0/8", "2001:db8::/32"] });
    expect((await publish("2001:db8::42")).statusCode).toBe(201);
    await start({}, { adminAllowedCidrs: ["10.0.0.0/8"] });
    expect((await publish("::ffff:10.9.9.9")).statusCode).toBe(201);
  });

  it("leaves public endpoints open to everyone", async () => {
    await start({}, { adminAllowedCidrs: ["10.0.0.0/8"] });
    const response = await app.inject({ url: "/v1/variants", remoteAddress: "203.0.113.7" });
    expect(response.statusCode).toBe(200);
  });
});

describe("other sites can't use the API from their pages", () => {
  const variants = (headers: Record<string, string>) =>
    app.inject({ url: "/v1/variants", headers });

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

    const preflight = await app.inject({
      method: "OPTIONS",
      url: "/v1/enquiries",
      headers: { origin: "https://evil.example", "access-control-request-method": "POST" },
    });
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("lets our app send an enquiry from its own origin (Idempotency-Key allowed)", async () => {
    await start();
    const preflight = await app.inject({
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
