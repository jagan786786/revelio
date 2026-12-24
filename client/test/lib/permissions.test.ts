import { describe, expect, it } from "vitest";
import { DEMO_ROLE_PERMISSIONS, type Permission } from "@/lib/permissions";
import { STAFF_ROLES, type Role } from "@/lib/roles";

const ROLES: Role[] = ["user", ...STAFF_ROLES];

const can = (role: Role, permission: Permission) =>
  DEMO_ROLE_PERMISSIONS[role].includes(permission);

const BUYER: Permission[] = [
  "account:read-own",
  "account:delete-own",
  "enquiries:create",
  "enquiries:read-own",
  "price-checks:own",
  "notifications:own",
];

describe("DEMO_ROLE_PERMISSIONS", () => {
  it("covers every role the app knows", () => {
    expect(Object.keys(DEMO_ROLE_PERMISSIONS).sort()).toEqual([...ROLES].sort());
  });

  it("knows exactly the roles the API can report", () => {
    expect(ROLES).toEqual(["user", "admin", "editor", "support"]);
  });

  it.each(["user", "editor", "support", "admin"] as const)(
    "lets %s do everything a buyer can, because staff are buyers too",
    (role) => {
      for (const permission of BUYER) expect(can(role, permission)).toBe(true);
    },
  );

  it("shows a buyer no admin screen", () => {
    expect(can("user", "prices:publish")).toBe(false);
    expect(can("user", "overview:read")).toBe(false);
    expect(can("user", "team:manage")).toBe(false);
  });

  it("lets an editor enter data but never see a buyer's details", () => {
    expect(can("editor", "prices:publish")).toBe(true);
    expect(can("editor", "catalogue:manage")).toBe(true);
    expect(can("editor", "enquiries:manage")).toBe(false);
  });

  it("lets support handle enquiries but change no prices", () => {
    expect(can("support", "enquiries:manage")).toBe(true);
    expect(can("support", "prices:publish")).toBe(false);
  });

  it("keeps the role log for admins alone", () => {
    expect(ROLES.filter((role) => can(role, "activity:read"))).toEqual(["admin"]);
  });

  it("cannot be changed at runtime", () => {
    expect(Object.isFrozen(DEMO_ROLE_PERMISSIONS)).toBe(true);
    for (const granted of Object.values(DEMO_ROLE_PERMISSIONS)) {
      expect(Object.isFrozen(granted)).toBe(true);
    }
  });
});
