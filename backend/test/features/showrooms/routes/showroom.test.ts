import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, context } = useHttpApp();

describe("GET /v1/showrooms", () => {
  it("ranks nearby showrooms with prices, reasons and contacts", async () => {
    await start();
    const response = await context().app.inject({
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
      const response = await context().app.inject({
        url: `/v1/showrooms?variantId=thar-lx-4wd-at&pincode=500084&${query}`,
      });
      expect(response.statusCode).toBe(400);
    }
  });

  it("shows one showroom with its contact and offers, or 404s", async () => {
    await start();
    const found = await context().app.inject({ url: "/v1/showrooms/near-motors" });
    expect(found.statusCode).toBe(200);
    expect(found.json<{ offers: unknown[] }>().offers).toHaveLength(1);
    expect((await context().app.inject({ url: "/v1/showrooms/nope" })).statusCode).toBe(404);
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
    context().app.inject({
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
    expect(context().showrooms.offers.find((o) => o.id === 1)?.validUntil).toBe("2026-12-20");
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
