import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import {
  can,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  type Permission,
} from "../../../src/shared/auth/permissions.js";
import {
  networkList,
  PUBLIC,
  registerAccessControl,
} from "../../../src/shared/security/access-control.js";

describe("access control is secure by default", () => {
  it("refuses a route that declares no access policy, the moment it is added", () => {
    const app = Fastify();
    registerAccessControl(app, { verifier: null, adminNetworks: [], closedAccounts: null });
    expect(() => app.get("/v1/forgot-the-guard", () => "oops")).toThrow(
      /declares no access policy/,
    );
  });

  it("starts when every route declares one", async () => {
    const app = Fastify();
    registerAccessControl(app, { verifier: null, adminNetworks: [], closedAccounts: null });
    app.get("/v1/fine", { config: { access: PUBLIC } }, () => "ok");
    await expect(app.ready()).resolves.toBeDefined();
    await app.close();
  });
});

describe("roles and permissions", () => {
  it("gives buyers only their own account, enquiries, history and notifications", () => {
    expect(ROLE_PERMISSIONS.user).toEqual([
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
    ]);
    for (const adminOnly of [
      "prices:publish",
      "offers:publish",
      "catalogue:manage",
      "enquiries:manage",
    ] as const) {
      expect(can("user", adminOnly)).toBe(false);
    }
  });

  it("gives admins every permission", () => {
    for (const permission of PERMISSIONS) expect(can("admin", permission)).toBe(true);
  });

  it("can't be changed at runtime, at any level", () => {
    expect(Object.isFrozen(ROLE_PERMISSIONS)).toBe(true);
    for (const permissions of Object.values(ROLE_PERMISSIONS)) {
      expect(Object.isFrozen(permissions)).toBe(true);
    }
    // A tampering attempt fails instead of quietly granting buyers admin rights.
    expect(() => (ROLE_PERMISSIONS.user as Permission[]).push("prices:publish")).toThrow(TypeError);
    expect(can("user", "prices:publish")).toBe(false);
  });
});

describe("networkList", () => {
  it("rejects malformed ranges", () => {
    expect(() => networkList(["10.0.0.0/33"])).toThrow(/Invalid CIDR/);
    expect(() => networkList(["not-an-ip/8"])).toThrow(/Invalid CIDR/);
  });

  it("matches IPv4 and IPv6 ranges", () => {
    const list = networkList(["10.0.0.0/8", "2001:db8::/32"]);
    expect(list?.check("10.20.30.40", "ipv4")).toBe(true);
    expect(list?.check("192.168.1.1", "ipv4")).toBe(false);
    expect(list?.check("2001:db8::1", "ipv6")).toBe(true);
  });

  it("is off when no ranges are set", () => {
    expect(networkList([])).toBeNull();
  });
});
