"use client";

import { useAuth, useSignIn } from "@clerk/nextjs";
import { ArrowLeft, Loader2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { authRoutes } from "@/config/clerk";
import { AuthCard, Field, FormAlert, OrDivider, PasswordField } from "./form-parts";
import { GoogleButton } from "./google-button";
import { useFinishAuth } from "@/features/auth/hooks/use-finish-auth";
import { callMessage, fieldMessage, globalMessage } from "@/features/auth/lib/clerk-errors";
import { codeSchema, signInSchema, type SignInValues } from "@/features/auth/lib/validation";

/**
 * The second step, when Clerk asks for one:
 * - totp: the account has an authenticator app (two-step verification is on).
 * - email: a code we email, for accounts with email 2-step, or when Clerk doesn't recognise
 *   this device ("client trust").
 * - backup: one of the account's backup codes, if the authenticator is lost.
 */
type SecondStep = "totp" | "email" | "backup";

export function SignInForm() {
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
