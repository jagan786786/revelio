"use client";

import { useAuth, useSignUp } from "@clerk/nextjs";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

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
import { useFinishAuth } from "@/features/auth/hooks/use-finish-auth";
import { callMessage, fieldMessage, globalMessage } from "@/features/auth/lib/clerk-errors";
import {
  codeSchema,
  signUpSchema,
  splitFullName,
  type SignUpValues,
} from "@/features/auth/lib/validation";

type Errors = Partial<Record<keyof SignUpValues | "code", string>>;

const RESEND_SECONDS = 30;

/** Each Zod issue on its field, keeping the first one per field. */
function issuesByField(issues: { path: PropertyKey[]; message: string }[]): Errors {
  const errors: Errors = {};
  for (const issue of issues) {
    const key = issue.path[0] as keyof Errors;
    errors[key] ??= issue.message;
  }
  return errors;
}

/**
 * Create an account: name, email, password and confirm password, then the 6-digit code
 * Clerk emails to prove the address. Google is offered first for one-tap sign-up.
 */
export function SignUpForm() {
  const { signUp, errors: clerkErrors, fetchStatus } = useSignUp();
  const { isLoaded } = useAuth();
  const finish = useFinishAuth();

  const [step, setStep] = useState<"details" | "verify">("details");
  const [values, setValues] = useState<SignUpValues>({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const busy = fetchStatus === "fetching";

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  const set = (key: keyof SignUpValues) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setValues((current) => ({ ...current, [key]: event.target.value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const submitDetails = async (event: FormEvent) => {
    event.preventDefault();
    setAlert(null);
    const parsed = signUpSchema.safeParse(values);
    if (!parsed.success) return setErrors(issuesByField(parsed.error.issues));

    const { error } = await signUp.password({
      ...splitFullName(parsed.data.fullName),
      emailAddress: parsed.data.email,
      password: parsed.data.password,
    });
    if (error) return setAlert(callMessage(error));

    const sent = await signUp.verifications.sendEmailCode();
    if (sent.error) return setAlert(callMessage(sent.error));
    setStep("verify");
    setResendIn(RESEND_SECONDS);
  };

  const submitCode = async (event: FormEvent) => {
    event.preventDefault();
    setAlert(null);
    const parsed = codeSchema.safeParse({ code });
    if (!parsed.success) return setErrors({ code: parsed.error.issues[0]?.message });

    const { error } = await signUp.verifications.verifyEmailCode({ code: parsed.data.code });
    if (error) return setAlert(callMessage(error));
    if (signUp.status === "complete") {
      await signUp.finalize({ navigate: finish });
    } else {
      setAlert("We couldn’t finish creating your account. Please start again.");
    }
  };

  const resend = async () => {
    setAlert(null);
    const { error } = await signUp.verifications.sendEmailCode();
    if (error) return setAlert(callMessage(error));
    setResendIn(RESEND_SECONDS);
  };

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
      description="Save your car, your price checks and your audited quotes."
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
          We never share your details with dealers.
        </p>
      </form>
    </AuthCard>
  );
}
