import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../src/testing/http-app.js";

const { start, context } = useHttpApp();
const ID = "00000000-0000-4000-8000-000000000000";

describe("role-based access, endpoint by endpoint", () => {
  // Every protected endpoint, and the lowest role that may call it.
  const protectedEndpoints = [
    { method: "GET", url: "/v1/me", role: "user" },
    { method: "GET", url: "/v1/enquiries", role: "user" },
    { method: "POST", url: "/v1/enquiries", role: "user" },
    { method: "POST", url: "/v1/admin/ex-showroom-prices", role: "admin" },
    { method: "POST", url: "/v1/admin/showroom-offers", role: "admin" },
    { method: "GET", url: "/v1/admin/showroom-offers/1/reviews", role: "admin" },
    { method: "POST", url: "/v1/admin/showroom-offers/1/reviews", role: "admin" },
    { method: "POST", url: "/v1/admin/tax-rules/1/review", role: "admin" },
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
    // Dealers: any signed-in person may ask; their membership decides (…/dealers.integration.test.ts).
    { method: "GET", url: "/v1/dealer", role: "user" },
    { method: "GET", url: "/v1/quote-requests", role: "user" },
    { method: "GET", url: "/v1/test-drives", role: "user" },
    { method: "GET", url: "/v1/admin/dealer-applications", role: "admin" },
    { method: "POST", url: `/v1/admin/dealer-applications/${ID}/decision`, role: "admin" },
    { method: "POST", url: `/v1/admin/dealer-branches/${ID}/decision`, role: "admin" },
    { method: "GET", url: "/v1/purchase-reports", role: "user" },
    { method: "POST", url: "/v1/purchase-reports", role: "user" },
    { method: "GET", url: "/v1/purchase-reports/showrooms", role: "user" },
    { method: "POST", url: `/v1/purchase-reports/${ID}/withdraw`, role: "user" },
    { method: "GET", url: "/v1/admin/purchase-reports", role: "admin" },
    { method: "POST", url: `/v1/admin/purchase-reports/${ID}/decision`, role: "admin" },
    { method: "GET", url: "/v1/admin/market/reviews", role: "admin" },
    { method: "POST", url: `/v1/admin/market/reviews/${ID}/decision`, role: "admin" },
    { method: "PUT", url: "/v1/admin/rtos/TG-07", role: "admin" },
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
    context().app.inject({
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
    context().app.inject({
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
    const response = await context().app.inject({
      url: "/v1/variants",
      remoteAddress: "203.0.113.7",
    });
    expect(response.statusCode).toBe(200);
  });
});
