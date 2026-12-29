"use client";

import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import Link from "next/link";
import { LegalLinks } from "@/components/shared/legal-links";
import { Button } from "@/components/ui/button";
import { authRoutes } from "@/config/clerk";
import {
  AuthCard,
  Field,
  FormAlert,
  OrDivider,
  PasswordChecklist,
  PasswordField,
} from "./form-parts";
import { GoogleButton } from "./google-button";
import { fieldMessage, globalMessage } from "../lib/clerk-errors";
import { useSignUpForm } from "../hooks/use-sign-up-form";

/**
 * Create an account: name, email, password and confirm password, then the 6-digit code
 * Clerk emails to prove the address. Google is offered first for one-tap sign-up.
 */
export function SignUpForm() {
  const {
    clerkErrors,
    isLoaded,
    step,
    setStep,
    values,
    code,
    setCode,
    errors,
    setErrors,
    alert,
    setAlert,
    resendIn,
    busy,
    set,
    submitDetails,
    submitCode,
    resend,
  } = useSignUpForm();
  if (step === "verify") {
    return (
      <AuthCard
        title="Check your email"
        description={
          <>
            We sent a 6-digit code to <strong className="text-foreground">{values.email}</strong>.
            It expires in 10 minutes.
          </>
        }
        footer={
          <button
            type="button"
            onClick={() => {
              setStep("details");
              setCode("");
            }}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Use a different email
          </button>
        }
      >
        <FormAlert message={alert ?? globalMessage(clerkErrors)} />
        <form onSubmit={(event) => void submitCode(event)} noValidate className="space-y-4">
          <Field
            label="Verification code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="123456"
            className="text-center text-lg tracking-[0.5em]"
            value={code}
            onChange={(event) => {
              setCode(event.target.value.replace(/\D/g, ""));
              setErrors({});
            }}
            error={errors.code ?? fieldMessage(clerkErrors.fields.code)}
            autoFocus
          />
          <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <MailCheck />}
            Verify and continue
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Didn’t get it?{" "}
            <button
              type="button"
              onClick={() => void resend()}
              disabled={resendIn > 0 || busy}
              className="font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
            >
              {resendIn > 0 ? `Resend in ${String(resendIn)}s` : "Resend code"}
            </button>
          </p>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Create your account"
      description="Save your car, your price checks and the quotes you checked."
      footer={
        <>
          Already have an account?{" "}
          <Link href={authRoutes.signIn} className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <FormAlert message={alert ?? globalMessage(clerkErrors)} />
      <GoogleButton onError={setAlert} />
      <OrDivider />
      <form onSubmit={(event) => void submitDetails(event)} noValidate className="space-y-4">
        <Field
          label="Full name"
          name="name"
          autoComplete="name"
          value={values.fullName}
          onChange={set("fullName")}
          error={errors.fullName ?? fieldMessage(clerkErrors.fields.firstName)}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={set("email")}
          error={errors.email ?? fieldMessage(clerkErrors.fields.emailAddress)}
        />
        <PasswordField
          label="Password"
          name="new-password"
          autoComplete="new-password"
          value={values.password}
          onChange={set("password")}
          error={errors.password ?? fieldMessage(clerkErrors.fields.password)}
          hint={<PasswordChecklist password={values.password} />}
        />
        <PasswordField
          label="Confirm password"
          name="confirm-password"
          autoComplete="new-password"
          value={values.confirmPassword}
          onChange={set("confirmPassword")}
          error={errors.confirmPassword}
        />
        {/* Clerk's bot protection renders its challenge here when it decides to show one. */}
        <div id="clerk-captcha" />
        <Button type="submit" size="lg" className="h-11 w-full" disabled={!isLoaded || busy}>
          {busy && <Loader2 className="animate-spin" />}
          Create account
        </Button>
        <p className="text-center text-xs leading-5 text-muted-foreground">
          A showroom gets your details only when you ask us to pass them on.
          <LegalLinks className="block" />
        </p>
      </form>
    </AuthCard>
  );
}
