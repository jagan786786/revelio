import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * A plain fake rather than vi.fn(): this Vitest version reports an error thrown by a vi.fn
 * implementation as a test failure even when the code under test catches it.
 */
type Claims = Record<string, unknown>;
let respond: () => Promise<Claims> = () => Promise.resolve({});
const calls: unknown[][] = [];
const verifyToken = {
  mockResolvedValue: (claims: Claims) => {
    respond = () => Promise.resolve(claims);
  },
  mockRejectWith: (error: Error) => {
    respond = () => Promise.reject(error);
  },
  mockReset: () => {
    calls.length = 0;
    respond = () => Promise.resolve({});
  },
};
vi.mock("@clerk/backend", () => ({
  verifyToken: (...args: unknown[]) => {
    calls.push(args);
    return respond();
  },
}));

const { ClerkTokenVerifier } = await import("../../../src/shared/auth/token-verifier.js");

const verifier = new ClerkTokenVerifier({
  secretKey: "sk_test_x",
  authorizedParties: ["https://app.fairquote.in"],
});

describe("ClerkTokenVerifier", () => {
  beforeEach(() => {
    verifyToken.mockReset();
  });

  it("checks the token against our secret key and allowed origins", async () => {
    verifyToken.mockResolvedValue({ sub: "user_1", sid: "sess_1", sts: "active" });
    await verifier.verify("t");

    expect(calls).toContainEqual([
      "t",
      {
        secretKey: "sk_test_x",
        authorizedParties: ["https://app.fairquote.in"],
        jwtKey: undefined,
      },
    ]);
  });

  it("reads the user, session and role from the claims", async () => {
    verifyToken.mockResolvedValue({ sub: "user_1", sid: "sess_1", metadata: { role: "admin" } });
    await expect(verifier.verify("t")).resolves.toEqual({
      userId: "user_1",
      role: "admin",
      sessionId: "sess_1",
    });
  });

  it("treats any other role value as a plain user", async () => {
    verifyToken.mockResolvedValue({ sub: "user_1", metadata: { role: "superuser" } });
    await expect(verifier.verify("t")).resolves.toMatchObject({ role: "user", sessionId: null });
  });

  it("rejects a session that still owes a required step", async () => {
    verifyToken.mockResolvedValue({ sub: "user_1", sid: "sess_1", sts: "pending" });
    await expect(verifier.verify("t")).rejects.toThrow("pending");
  });

  it("rejects a token without a subject", async () => {
    verifyToken.mockResolvedValue({ sid: "sess_1" });
    await expect(verifier.verify("t")).rejects.toThrow("no subject");
  });

  it("passes on Clerk's own rejection (expired, bad signature, wrong origin)", async () => {
    verifyToken.mockRejectWith(new Error("TokenExpired"));
    const error = await verifier.verify("t").then(
      () => null,
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("TokenExpired");
  });
});
