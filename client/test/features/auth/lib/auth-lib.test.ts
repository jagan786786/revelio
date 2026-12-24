import { describe, expect, it } from "vitest";

import { safeRedirectPath } from "@/features/auth/lib/redirect";
import {
  newPasswordSchema,
  signInSchema,
  signUpSchema,
  splitFullName,
} from "@/features/auth/lib/validation";

const origin = "https://app.fairquote.in";
const valid = {
  fullName: "Sai Krishna",
  email: "sai@example.com",
  password: "fairprice9",
  confirmPassword: "fairprice9",
};

const errorsOf = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) =>
  // The first problem per field, as the form shows it.
  Object.fromEntries(
    [...(result.error?.issues ?? [])]
      .reverse()
      .map((issue) => [issue.path.join("."), issue.message]),
  );

describe("signUpSchema", () => {
  it("accepts a complete, matching form", () => {
    expect(signUpSchema.safeParse(valid).success).toBe(true);
  });

  it("says when the passwords don't match", () => {
    expect(errorsOf(signUpSchema.safeParse({ ...valid, confirmPassword: "fairprice8" }))).toEqual({
      confirmPassword: "The passwords don’t match.",
    });
  });

  it.each([
    ["short", "a1b2c3", "Use at least 8 characters."],
    ["letters only", "fairprices", "Use a letter and a number or symbol."],
    ["too long", `a1${"x".repeat(71)}`, "Use 72 characters or fewer."],
  ])("rejects a %s password", (_case, password, message) => {
    const result = signUpSchema.safeParse({ ...valid, password, confirmPassword: password });
    expect(errorsOf(result).password).toBe(message);
  });

  it("checks the name and email", () => {
    const errors = errorsOf(
      signUpSchema.safeParse({ ...valid, fullName: "<script>", email: "sai@" }),
    );
    expect(errors.fullName).toBe("Use letters, spaces, apostrophes and hyphens.");
    expect(errors.email).toBe("Enter an email like name@example.com.");
  });

  it("accepts names in Indian scripts", () => {
    expect(signUpSchema.safeParse({ ...valid, fullName: "సాయి కృష్ణ" }).success).toBe(true);
  });
});

describe("signInSchema and newPasswordSchema", () => {
  it("needs an email and a password to sign in", () => {
    expect(errorsOf(signInSchema.safeParse({ email: "", password: "" }))).toEqual({
      email: "Enter your email address.",
      password: "Enter your password.",
    });
  });

  it("applies the same password rules to a reset", () => {
    expect(
      errorsOf(newPasswordSchema.safeParse({ password: "short", confirmPassword: "short" }))
        .password,
    ).toBe("Use at least 8 characters.");
  });
});

describe("splitFullName", () => {
  it.each([
    ["Sai Krishna Kompelly", { firstName: "Sai", lastName: "Krishna Kompelly" }],
    ["  Priya  ", { firstName: "Priya" }],
  ])("%s", (name, expected) => {
    expect(splitFullName(name)).toEqual(expected);
  });
});

describe("safeRedirectPath", () => {
  it.each([
    ["a path on this site", `${origin}/compare?variant=x#top`, "/compare?variant=x#top"],
    ["a relative path", "/quote-checker", "/quote-checker"],
    ["another site", "https://evil.example/phish", "/"],
    ["a protocol-relative URL", "//evil.example", "/"],
    ["a javascript: URL", "javascript:alert(1)", "/"],
    ["the sign-in page itself", `${origin}/sign-in`, "/"],
    ["nothing", null, "/"],
  ])("%s", (_case, target, expected) => {
    expect(safeRedirectPath(target, origin)).toBe(expected);
  });
});
