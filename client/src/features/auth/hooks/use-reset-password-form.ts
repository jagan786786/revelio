"use client";

import { useAuth, useSignIn } from "@clerk/nextjs";
import { useState, type FormEvent } from "react";
import { useFinishAuth } from "./use-finish-auth";
import { callMessage, globalMessage } from "../lib/clerk-errors";
import { codeSchema, newPasswordSchema, signInSchema } from "../lib/validation";

/** State and handlers for <ResetPasswordForm>. The component only renders what this returns. */
export function useResetPasswordForm() {
  const { signIn, errors: clerkErrors, fetchStatus } = useSignIn();
  const { isLoaded } = useAuth();
  const finish = useFinishAuth();

  const [step, setStep] = useState<"email" | "code" | "password">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<Record<string, string | undefined>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const busy = fetchStatus === "fetching";

  const sendCode = async (event: FormEvent) => {
    event.preventDefault();
    setAlert(null);
    const parsed = signInSchema.shape.email.safeParse(email);
    if (!parsed.success) return setError({ email: parsed.error.issues[0]?.message });
    const created = await signIn.create({ identifier: parsed.data });
    if (created.error) return setAlert(callMessage(created.error));
    const sent = await signIn.resetPasswordEmailCode.sendCode();
    if (sent.error) return setAlert(callMessage(sent.error));
    setStep("code");
  };

  const verifyCode = async (event: FormEvent) => {
    event.preventDefault();
    setAlert(null);
    const parsed = codeSchema.safeParse({ code });
    if (!parsed.success) return setError({ code: parsed.error.issues[0]?.message });
    const { error: verifyError } = await signIn.resetPasswordEmailCode.verifyCode({ code });
    if (verifyError) return setAlert(callMessage(verifyError));
    setStep("password");
  };

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    setAlert(null);
    const parsed = newPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setError(next);
    }
    const { error: submitError } = await signIn.resetPasswordEmailCode.submitPassword({
      password,
      signOutOfOtherSessions: true,
    });
    if (submitError) return setAlert(callMessage(submitError));
    if (signIn.status === "complete") await signIn.finalize({ navigate: finish });
    else setAlert("Your password changed, but we couldn’t sign you in. Please sign in again.");
  };

  const message = alert ?? globalMessage(clerkErrors);

  return {
    clerkErrors,
    isLoaded,
    step,
    email,
    setEmail,
    code,
    setCode,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    error,
    busy,
    sendCode,
    verifyCode,
    submitPassword,
    message,
  };
}
