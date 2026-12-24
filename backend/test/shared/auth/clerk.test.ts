import { afterEach, describe, expect, it } from "vitest";
import { Clerk } from "../../../src/shared/auth/clerk.js";

const options = { secretKey: "sk_test_x", authorizedParties: ["http://localhost:3000"] };

describe("Clerk singleton", () => {
  afterEach(() => {
    Clerk.reset();
  });

  it("returns the same instance and verifier on every init", () => {
    const first = Clerk.init(options);
    const second = Clerk.init(options);
    expect(second).toBe(first);
    expect(second.verifier).toBe(first.verifier);
    expect(Clerk.instance()).toBe(first);
  });

  it("creates the Backend API client once, on first use", () => {
    const clerk = Clerk.init(options);
    expect(clerk.client).toBe(clerk.client);
  });

  it("refuses different settings", () => {
    Clerk.init(options);
    expect(() => Clerk.init({ ...options, secretKey: "sk_test_other" })).toThrow(
      /different settings/,
    );
    expect(() => Clerk.init({ ...options, authorizedParties: ["https://evil.example"] })).toThrow(
      /different settings/,
    );
  });

  it("throws if used before init", () => {
    expect(Clerk.isInitialised()).toBe(false);
    expect(() => Clerk.instance()).toThrow(/has not been called/);
  });
});
