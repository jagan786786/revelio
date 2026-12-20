import { describe, expect, it } from "vitest";

import { roleFromClaims } from "./roles";

describe("roleFromClaims", () => {
  it("reads admin from the session's public metadata", () => {
    expect(roleFromClaims({ metadata: { role: "admin" } })).toBe("admin");
  });

  it("treats everything else as a buyer", () => {
    expect(roleFromClaims(null)).toBe("user");
    expect(roleFromClaims({})).toBe("user");
    expect(roleFromClaims({ metadata: { role: "superuser" } })).toBe("user");
    expect(roleFromClaims({ metadata: { role: ["admin"] } })).toBe("user");
  });
});
