"use client";

import { useAuth, useSignIn } from "@clerk/nextjs";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { authRoutes } from "@/config/clerk";
import { AuthCard, Field, FormAlert, PasswordChecklist, PasswordField } from "./form-parts";
import { useFinishAuth } from "@/features/auth/hooks/use-finish-auth";
import { callMessage, fieldMessage, globalMessage } from "@/features/auth/lib/clerk-errors";
import { codeSchema, newPasswordSchema, signInSchema } from "@/features/auth/lib/validation";

/**
 * Forgot password: email → 6-digit code → new password. Choosing a new password signs the
 * buyer in, and signs out every other device, in case the old password leaked.
 */
export function ResetPasswordForm() {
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

  const footer = (
    <Link
      href={authRoutes.signIn}
      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      Back to sign in
    </Link>
  );
  const message = alert ?? globalMessage(clerkErrors);

  if (step === "password") {
    return (
      <AuthCard
        title="Choose a new password"
        description="You’ll be signed in on this device and signed out everywhere else."
        footer={footer}
      >
        <FormAlert message={message} />
        <form onSubmit={(event) => void submitPassword(event)} noValidate className="space-y-4">
          <PasswordField
            label="New password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={error.password ?? fieldMessage(clerkErrors.fields.password)}
            hint={<PasswordChecklist password={password} />}
          />
          <PasswordField
            label="Confirm new password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            error={error.confirmPassword}
          />
          <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            Save and sign in
          </Button>
        </form>
      </AuthCard>
    );
  }

  if (step === "code") {
    return (
      <AuthCard
        title="Check your email"
        description={`We sent a 6-digit code to ${email}.`}
        footer={footer}
      >
        <FormAlert message={message} />
        <form onSubmit={(event) => void verifyCode(event)} noValidate className="space-y-4">
          <Field
            label="Reset code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="text-center text-lg tracking-[0.5em]"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            error={error.code ?? fieldMessage(clerkErrors.fields.code)}
            autoFocus
          />
          <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            Continue
          </Button>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Reset your password"
      description="Enter your account’s email and we’ll send you a code."
      footer={footer}
    >
      <FormAlert message={message} />
      <form onSubmit={(event) => void sendCode(event)} noValidate className="space-y-4">
        <Field
          label="Email"
          type="email"
          autoComplete="username"
          inputMode="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={error.email ?? fieldMessage(clerkErrors.fields.identifier)}
          autoFocus
        />
        <Button type="submit" size="lg" className="h-11 w-full" disabled={!isLoaded || busy}>
          {busy && <Loader2 className="animate-spin" />}
          Send reset code
        </Button>
      </form>
    </AuthCard>
  );
}
