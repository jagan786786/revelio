"use client";

import { ArrowLeft, Loader2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { authRoutes } from "@/config/clerk";
import { AuthCard, Field, FormAlert, OrDivider, PasswordField } from "./form-parts";
import { GoogleButton } from "./google-button";
import { fieldMessage, globalMessage } from "../lib/clerk-errors";
import { useSignInForm } from "../hooks/use-sign-in-form";

export function SignInForm() {
  const {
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
  } = useSignInForm();
  if (second) {
    const copy = {
      totp: {
        title: "Two-step verification",
        description: "Enter the 6-digit code from your authenticator app.",
        label: "Authenticator code",
      },
      email: {
        title: "Check your email",
        description: `We sent a 6-digit code to ${values.email} to confirm it’s you.`,
        label: "Verification code",
      },
      backup: {
        title: "Use a backup code",
        description: "Enter one of the backup codes you saved when you turned on two-step.",
        label: "Backup code",
      },
    }[second];

    return (
      <AuthCard
        title={copy.title}
        description={copy.description}
        footer={
          <button
            type="button"
            onClick={() => void startOver()}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Back to sign in
          </button>
        }
      >
        <FormAlert message={alert ?? globalMessage(clerkErrors)} />
        <form onSubmit={(event) => void submitCode(event)} noValidate className="space-y-4">
          <Field
            label={copy.label}
            name="code"
            inputMode={second === "backup" ? "text" : "numeric"}
            autoComplete="one-time-code"
            maxLength={second === "backup" ? 32 : 6}
            className={second === "backup" ? undefined : "text-center text-lg tracking-[0.5em]"}
            value={code}
            onChange={(event) => {
              setCode(
                second === "backup" ? event.target.value : event.target.value.replace(/\D/g, ""),
              );
              setErrors({});
            }}
            error={errors.code ?? fieldMessage(clerkErrors.fields.code)}
            autoFocus
          />
          <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
            Verify
          </Button>
          {second === "totp" && (
            <p className="text-center text-sm">
              <button
                type="button"
                onClick={() => {
                  setSecond("backup");
                  setCode("");
                }}
                className="font-medium text-primary hover:underline"
              >
                Use a backup code instead
              </button>
            </p>
          )}
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Welcome back"
      description="Sign in to see your car, your checks and your negotiation pack."
      footer={
        <>
          New to FairQuote?{" "}
          <Link href={authRoutes.signUp} className="font-semibold text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <FormAlert message={alert ?? globalMessage(clerkErrors)} />
      <GoogleButton onError={setAlert} />
      <OrDivider />
      <form onSubmit={(event) => void submitPassword(event)} noValidate className="space-y-4">
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          value={values.email}
          onChange={set("email")}
          error={errors.email ?? fieldMessage(clerkErrors.fields.identifier)}
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          value={values.password}
          onChange={set("password")}
          error={errors.password ?? fieldMessage(clerkErrors.fields.password)}
          labelAside={
            <Link
              href={authRoutes.resetPassword}
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          }
        />
        <Button type="submit" size="lg" className="h-11 w-full" disabled={!isLoaded || busy}>
          {busy && <Loader2 className="animate-spin" />}
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
