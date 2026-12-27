import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Clerk's hooks are replaced with small fakes that record what the forms ask for, so these
 * tests check our flow (validation, order of calls, which step comes next), not Clerk.
 * Plain functions, not vi.fn(), for anything that can fail: this Vitest version reports an
 * error from a vi.fn implementation as a test failure even when the form handles it.
 */
type Result = { error: { message: string; longMessage?: string } | null };
const ok: Result = { error: null };

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => null,
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams("redirect_url=/compare"),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const calls: { name: string; args: unknown[] }[] = [];
const record =
  (name: string, result: () => Result = () => ok) =>
  (...args: unknown[]) => {
    calls.push({ name, args });
    return Promise.resolve(result());
  };

let signUpPasswordResult: Result = ok;
const signUp = {
  status: "missing_requirements" as string,
  missingFields: [] as string[],
  password: record("signUp.password", () => signUpPasswordResult),
  verifications: {
    sendEmailCode: record("signUp.sendEmailCode"),
    verifyEmailCode: (...args: unknown[]) => {
      calls.push({ name: "signUp.verifyEmailCode", args });
      signUp.status = "complete";
      return Promise.resolve(ok);
    },
  },
  finalize: (params: { navigate: (p: unknown) => void }) => {
    calls.push({ name: "signUp.finalize", args: [] });
    params.navigate({ session: {}, decorateUrl: (url: string) => url });
    return Promise.resolve(ok);
  },
};

let signInStatus = "complete";
let signInPasswordResult: Result = ok;
const signIn = {
  get status() {
    return signInStatus;
  },
  supportedSecondFactors: [] as { strategy: string }[],
  password: record("signIn.password", () => signInPasswordResult),
  sso: record("signIn.sso"),
  reset: record("signIn.reset"),
  mfa: {
    sendEmailCode: record("signIn.mfa.sendEmailCode"),
    verifyEmailCode: record("signIn.mfa.verifyEmailCode"),
    verifyTOTP: (...args: unknown[]) => {
      calls.push({ name: "signIn.mfa.verifyTOTP", args });
      signInStatus = "complete";
      return Promise.resolve(ok);
    },
    verifyBackupCode: record("signIn.mfa.verifyBackupCode"),
  },
  finalize: (params: { navigate: (p: unknown) => void }) => {
    calls.push({ name: "signIn.finalize", args: [] });
    params.navigate({ session: {}, decorateUrl: (url: string) => url });
    return Promise.resolve(ok);
  },
};

const noErrors = {
  fields: new Proxy({}, { get: () => null }),
  raw: null,
  global: null,
};

vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true }),
  useSignUp: () => ({ signUp, errors: noErrors, fetchStatus: "idle" }),
  useSignIn: () => ({ signIn, errors: noErrors, fetchStatus: "idle" }),
}));

const { SignUpForm } = await import("@/features/auth/components/sign-up-form");
const { SignInForm } = await import("@/features/auth/components/sign-in-form");

const names = () => calls.map((call) => call.name);
const type = (label: RegExp | string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

beforeEach(() => {
  calls.length = 0;
  push.mockReset();
  signUp.status = "missing_requirements";
  signUpPasswordResult = ok;
  signInStatus = "complete";
  signInPasswordResult = ok;
  signIn.supportedSecondFactors = [];
});

describe("SignUpForm", () => {
  const fillDetails = (confirm = "fairprice9") => {
    type("Full name", "Sai Krishna Kompelly");
    type("Email", "sai@example.com");
    type("Password", "fairprice9");
    type("Confirm password", confirm);
  };

  it("ticks each password rule as it's met", () => {
    render(<SignUpForm />);
    const rules = () => screen.getByRole("list", { name: "Password requirements" }).textContent;

    type("Password", "fair");
    expect(rules()).toContain("At least 8 characters (not yet)");
    expect(rules()).toContain("A letter (done)");

    type("Password", "fairprice9");
    expect(rules()).not.toContain("(not yet)");
  });

  it("doesn't call Clerk when the passwords don't match", async () => {
    render(<SignUpForm />);
    fillDetails("fairprice8");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("The passwords don’t match.")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("creates the account, emails a code, verifies it and goes where the buyer was heading", async () => {
    render(<SignUpForm />);
    fillDetails();
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(calls[0]).toEqual({
      name: "signUp.password",
      args: [
        {
          firstName: "Sai",
          lastName: "Krishna Kompelly",
          emailAddress: "sai@example.com",
          password: "fairprice9",
        },
      ],
    });
    expect(names()).toEqual(["signUp.password", "signUp.sendEmailCode"]);

    type("Verification code", "123456");
    fireEvent.click(screen.getByRole("button", { name: /Verify and continue/ }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/compare"));
    expect(names()).toEqual([
      "signUp.password",
      "signUp.sendEmailCode",
      "signUp.verifyEmailCode",
      "signUp.finalize",
    ]);
  });

  it("shows Clerk's message, for example a password found in a breach", async () => {
    signUpPasswordResult = {
      error: {
        message: "Password has been found in an online data breach.",
        longMessage: "This password has appeared in a data breach. Please use another one.",
      },
    };
    render(<SignUpForm />);
    fillDetails();
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This password has appeared in a data breach. Please use another one.",
    );
    expect(names()).toEqual(["signUp.password"]);
  });

  it("starts Google sign-in with our callback and the buyer's destination", async () => {
    render(<SignUpForm />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    await waitFor(() => expect(names()).toEqual(["signIn.sso"]));
    expect(calls[0]?.args[0]).toEqual({
      strategy: "oauth_google",
      redirectCallbackUrl: "/sso-callback",
      redirectUrl: "/compare",
    });
  });
});

describe("SignInForm", () => {
  const signInWith = (password = "fairprice9") => {
    type("Email", "sai@example.com");
    type("Password", password);
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  };

  it("signs in with email and password", async () => {
    render(<SignInForm />);
    signInWith();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/compare"));
    expect(calls[0]).toEqual({
      name: "signIn.password",
      args: [{ emailAddress: "sai@example.com", password: "fairprice9" }],
    });
  });

  it("asks for the authenticator code when two-step is on", async () => {
    signInStatus = "needs_second_factor";
    signIn.supportedSecondFactors = [{ strategy: "totp" }];
    render(<SignInForm />);
    signInWith();

    expect(await screen.findByText("Two-step verification")).toBeInTheDocument();
    type("Authenticator code", "654321");
    fireEvent.click(screen.getByRole("button", { name: /Verify/ }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/compare"));
    expect(names()).toEqual(["signIn.password", "signIn.mfa.verifyTOTP", "signIn.finalize"]);
  });

  it("emails a code when Clerk doesn't recognise the device", async () => {
    signInStatus = "needs_client_trust";
    signIn.supportedSecondFactors = [{ strategy: "email_code" }];
    render(<SignInForm />);
    signInWith();

    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(names()).toEqual(["signIn.password", "signIn.mfa.sendEmailCode"]);
  });

  it("shows Clerk’s message for a wrong password and stays on the page", async () => {
    signInPasswordResult = { error: { message: "Password is incorrect. Try again." } };
    render(<SignInForm />);
    signInWith("wrong-pass1");

    expect(await screen.findByRole("alert")).toHaveTextContent("Password is incorrect. Try again.");
    expect(push).not.toHaveBeenCalled();
  });
});
