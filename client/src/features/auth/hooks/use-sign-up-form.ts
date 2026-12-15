"use client";

import { useAuth, useSignUp } from "@clerk/nextjs";
import { useEffect, useState, type FormEvent } from "react";
import { useFinishAuth } from "./use-finish-auth";
import { callMessage } from "../lib/clerk-errors";
import { codeSchema, signUpSchema, splitFullName, type SignUpValues } from "../lib/validation";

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

/** State and handlers for <SignUpForm>. The component only renders what this returns. */
export function useSignUpForm() {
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

  return {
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
  };
}
