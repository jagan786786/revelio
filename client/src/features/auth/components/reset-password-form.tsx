"use client";

import { authRoutes } from "@/config/clerk";
import Link from "next/link";
import { Loader2, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthCard, Field, FormAlert, PasswordChecklist, PasswordField } from "./form-parts";
import { fieldMessage } from "../lib/clerk-errors";
import { useResetPasswordForm } from "../hooks/use-reset-password-form";

/**
 * Forgot password: email → 6-digit code → new password. Choosing a new password signs the
 * buyer in, and signs out every other device, in case the old password leaked.
 */
export function ResetPasswordForm() {
  const {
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
  } = useResetPasswordForm();
  const footer = (
    <Link
      href={authRoutes.signIn}
      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      Back to sign in
    </Link>
  );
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
