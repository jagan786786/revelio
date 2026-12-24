import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, context } = useHttpApp();
const fairPriceUrl = "/v1/fair-price?variantId=thar-lx-4wd-at&pincode=500084";

describe("GET /v1/fair-price", () => {
  it("returns the breakdown in paise with cache and security headers", async () => {
    await start();
    const response = await context().app.inject({ method: "GET", url: fairPriceUrl });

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
    const response = await context().app.inject({ method: "GET", url: fairPriceUrl });

    expect(response.json<{ asOf: string }>().asOf).toBe("2026-12-11");
    expect(response.headers["cache-control"]).toBe("public, max-age=120");
  });

  it("caches a dated price normally, because it can't go stale overnight", async () => {
    await start({}, {}, new Date("2026-12-11T18:28:00Z"));
    const response = await context().app.inject({
      method: "GET",
      url: `${fairPriceUrl}&asOf=2026-12-11`,
    });

    expect(response.headers["cache-control"]).toBe(
      "public, max-age=300, stale-while-revalidate=60",
    );
  });

  it("returns 400 with every invalid field listed", async () => {
    await start();
    const response = await context().app.inject({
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
    const response = await context().app.inject({
      method: "GET",
      url: `${fairPriceUrl}&owner=company`,
    });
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
    const response = await context().app.inject({ method: "GET", url });

    expect(response.statusCode).toBe(status);
    const body = response.json<{ status: number; code: string; requestId: string }>();
    expect(body).toMatchObject({ status, code });
    expect(body.requestId).toBe(response.headers["x-request-id"]);
  });

  it("never leaks the message of an unexpected error", async () => {
    await start();
    context().repository.findLocation = () =>
      Promise.reject(new Error('relation "secret_table" does not exist'));
    const response = await context().app.inject({ method: "GET", url: fairPriceUrl });

    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain("secret_table");
    expect(response.json()).toMatchObject({ code: "internal_error" });
  });
});

it("GET /v1/variants lists the catalogue", async () => {
  await start();
  const response = await context().app.inject({ method: "GET", url: "/v1/variants" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    data: [
      expect.objectContaining({ id: "thar-lx-4wd-at", fuel: "diesel" }),
      expect.objectContaining({ id: "nexon-ev-creative-45", fuel: "electric" }),
    ],
  });
});
