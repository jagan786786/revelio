import { describe, expect, it } from "vitest";
import {
  can,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  type Permission,
} from "../../../src/shared/auth/permissions.js";
import type { Role } from "../../../src/shared/auth/token-verifier.js";

const ROLES = Object.keys(ROLE_PERMISSIONS) as Role[];

/** What a signed-in buyer may do, whatever else their role adds. */
const BUYER_PERMISSIONS: Permission[] = [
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
];

describe("can", () => {
  it("lets a buyer manage their own account and enquiries", () => {
    for (const permission of BUYER_PERMISSIONS) expect(can("user", permission)).toBe(true);
  });

  it.each(["user", "editor", "support", "admin"] as const)(
    "lets %s do everything a buyer can, because staff are buyers too",
    (role) => {
      for (const permission of BUYER_PERMISSIONS) expect(can(role, permission)).toBe(true);
    },
  );

  it("gives a buyer nothing an admin screen needs", () => {
    const staffOnly = PERMISSIONS.filter((permission) => !BUYER_PERMISSIONS.includes(permission));

    expect(staffOnly.filter((permission) => can("user", permission))).toEqual([]);
  });

  it("lets an editor enter data but never see a buyer's details", () => {
    expect(can("editor", "prices:publish")).toBe(true);
    expect(can("editor", "offers:publish")).toBe(true);
    // Whoever enters a quote isn't the one who vouches for it.
    expect(can("editor", "offers:review")).toBe(false);
    expect(can("editor", "catalogue:manage")).toBe(true);
    expect(can("editor", "enquiries:manage")).toBe(false);
  });

  it("lets support handle enquiries but change no prices", () => {
    expect(can("support", "enquiries:manage")).toBe(true);
    expect(can("support", "prices:publish")).toBe(false);
    expect(can("support", "offers:publish")).toBe(false);
    expect(can("support", "catalogue:manage")).toBe(false);
  });

  it.each(["editor", "support"] as const)(
    "does not let %s change the team or the rules",
    (role) => {
      expect(can(role, "team:manage")).toBe(false);
      expect(can(role, "rules:manage")).toBe(false);
    },
  );

  it("gives an admin every permission there is", () => {
    for (const permission of PERMISSIONS) expect(can("admin", permission)).toBe(true);
  });

  it("keeps the role log for admins alone", () => {
    expect(ROLES.filter((role) => can(role, "activity:read"))).toEqual(["admin"]);
  });

  it("shows the overview to every staff role, and to no buyer", () => {
    expect(ROLES.filter((role) => can(role, "overview:read"))).toEqual([
      "editor",
      "support",
      "admin",
    ]);
  });
});

describe("ROLE_PERMISSIONS", () => {
  it("covers every role the token verifier can report", () => {
    expect(ROLES).toEqual(["user", "editor", "support", "admin"]);
  });

  it("grants nothing that is not a declared permission", () => {
    for (const [role, granted] of Object.entries(ROLE_PERMISSIONS)) {
      expect(granted.filter((permission) => !PERMISSIONS.includes(permission))).toEqual([]);
      expect(role).toBeTruthy();
    }
  });

  it("names each permission once", () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length);
  });

  it("gives every permission to at least one role, so none is unreachable", () => {
    const unreachable = PERMISSIONS.filter((permission) =>
      ROLES.every((role) => !can(role, permission)),
    );

    expect(unreachable).toEqual([]);
  });

  it("cannot be changed at runtime, because authorization reads it on every request", () => {
    expect(Object.isFrozen(ROLE_PERMISSIONS)).toBe(true);
    for (const granted of Object.values(ROLE_PERMISSIONS))
      expect(Object.isFrozen(granted)).toBe(true);
  });

  it("survives an attempt to grant a buyer more", () => {
    const buyer = ROLE_PERMISSIONS.user as Permission[];

    expect(() => buyer.push("team:manage")).toThrow(TypeError);
    expect(can("user", "team:manage")).toBe(false);
  });
});
