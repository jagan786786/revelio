import { describe, expect, it } from "vitest";

import { roleFromClaims } from "@/lib/roles";

describe("roleFromClaims", () => {
  it("reads admin from the session's public metadata", () => {
    expect(roleFromClaims({ metadata: { role: "admin" } })).toBe("admin");
  });

  it("reads the other staff roles", () => {
    expect(roleFromClaims({ metadata: { role: "editor" } })).toBe("editor");
    expect(roleFromClaims({ metadata: { role: "support" } })).toBe("support");
  });

  it("treats everything else as a buyer", () => {
    expect(roleFromClaims(null)).toBe("user");
    expect(roleFromClaims({})).toBe("user");
    expect(roleFromClaims({ metadata: { role: "superuser" } })).toBe("user");
    expect(roleFromClaims({ metadata: { role: ["admin"] } })).toBe("user");
  });
});
