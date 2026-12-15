"use client";

import { useAuth, useSignIn } from "@clerk/nextjs";
import { useState, type FormEvent } from "react";
import { useFinishAuth } from "./use-finish-auth";
import { callMessage } from "../lib/clerk-errors";
import { codeSchema, signInSchema, type SignInValues } from "../lib/validation";

/**
 * The second step, when Clerk asks for one:
 * - totp: the account has an authenticator app (two-step verification is on).
 * - email: a code we email, for accounts with email 2-step, or when Clerk doesn't recognise
 *   this device ("client trust").
 * - backup: one of the account's backup codes, if the authenticator is lost.
 */
type SecondStep = "totp" | "email" | "backup";

/** State and handlers for <SignInForm>. The component only renders what this returns. */
export function useSignInForm() {
  const { signIn, errors: clerkErrors, fetchStatus } = useSignIn();
  const { isLoaded } = useAuth();
  const finish = useFinishAuth();

  const [values, setValues] = useState<SignInValues>({ email: "", password: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof SignInValues | "code", string>>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [second, setSecond] = useState<SecondStep | null>(null);
  const [code, setCode] = useState("");
  const busy = fetchStatus === "fetching";

  const set = (key: keyof SignInValues) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setValues((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const startEmailCode = async () => {
    const { error } = await signIn.mfa.sendEmailCode();
    if (error) return setAlert(callMessage(error));
    setSecond("email");
  };

  /** After the password: finish, or move to whichever second step Clerk wants. */
  const continueAfterPassword = async () => {
    if (signIn.status === "complete") return signIn.finalize({ navigate: finish });
    const factors = signIn.supportedSecondFactors.map((factor) => factor.strategy);
    if (signIn.status === "needs_second_factor") {
      if (factors.includes("totp")) return setSecond("totp");
      if (factors.includes("email_code")) return startEmailCode();
    }
    if (signIn.status === "needs_client_trust" && factors.includes("email_code")) {
      return startEmailCode();
    }
    setAlert("This account needs a sign-in step we don’t support yet. Please contact support.");
  };

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    setAlert(null);
    const parsed = signInSchema.safeParse(values);
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const issue of parsed.error.issues) {
        next[issue.path[0] as keyof SignInValues] ??= issue.message;
      }
      return setErrors(next);
    }
    const { error } = await signIn.password({
      emailAddress: parsed.data.email,
      password: parsed.data.password,
    });
    if (error) return setAlert(callMessage(error));
    await continueAfterPassword();
  };

  const submitCode = async (event: FormEvent) => {
    event.preventDefault();
    setAlert(null);
    if (second !== "backup") {
      const parsed = codeSchema.safeParse({ code });
      if (!parsed.success) return setErrors({ code: parsed.error.issues[0]?.message });
    }
    const verify =
      second === "totp"
        ? signIn.mfa.verifyTOTP({ code })
        : second === "backup"
          ? signIn.mfa.verifyBackupCode({ code: code.trim() })
          : signIn.mfa.verifyEmailCode({ code });
    const { error } = await verify;
    if (error) return setAlert(callMessage(error));
    if (signIn.status === "complete") await signIn.finalize({ navigate: finish });
    else setAlert("That didn’t complete sign-in. Please try again.");
  };

  const startOver = async () => {
    await signIn.reset();
    setSecond(null);
    setCode("");
    setAlert(null);
  };

  return {
    clerkErrors,
    isLoaded,
    values,
    errors,
    setErrors,
    alert,
    setAlert,
    second,
    setSecond,
    code,
    setCode,
    busy,
    set,
    submitPassword,
    submitCode,
    startOver,
  };
}
