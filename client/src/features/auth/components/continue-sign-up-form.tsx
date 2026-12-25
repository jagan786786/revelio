"use client";

import { useSignUp } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { authRoutes } from "@/config/clerk";
import { AuthCard, Field, FormAlert } from "./form-parts";
import { useFinishAuth } from "../hooks/use-finish-auth";
import { callMessage, globalMessage } from "../lib/clerk-errors";
import { fullNameSchema, splitFullName } from "../lib/validation";

/**
 * A new account from Google that still needs something Clerk requires (usually the name,
 * when the Google profile has none). Anything we can't collect here sends the visitor to
 * sign up with email instead.
 */
export function ContinueSignUpForm() {
  const { signUp, errors: clerkErrors, fetchStatus } = useSignUp();
  const finish = useFinishAuth();
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const busy = fetchStatus === "fetching";

  const missing = signUp.missingFields;
  const needsName = missing.includes("first_name") || missing.includes("last_name");
  const unsupported = missing.filter((field) => field !== "first_name" && field !== "last_name");
  const stuck = unsupported.length > 0 || (!needsName && signUp.status !== "complete");

  // Clerk is asking for something this form cannot collect. Say which field in the console:
  // without it the dead end below is undiagnosable, and the fix is a dashboard setting.
  // Field names only, never a value, so nothing about the person is logged.
  useEffect(() => {
    if (!stuck) return;
    console.warn(
      "[auth] Google sign-up could not be finished here.",
      `status=${signUp.status ?? "null"}`,
      `missingFields=[${missing.join(", ")}]`,
      `unverifiedFields=[${signUp.unverifiedFields.join(", ")}]`,
    );
  }, [stuck, signUp.status, signUp.unverifiedFields, missing]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setAlert(null);
    const parsed = fullNameSchema.safeParse(fullName);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? null);
    const { error: updateError } = await signUp.update(splitFullName(parsed.data));
    if (updateError) return setAlert(callMessage(updateError));
    if (signUp.status === "complete") await signUp.finalize({ navigate: finish });
    else setAlert("We still need more details. Please sign up with your email instead.");
  };

  if (stuck) {
    return (
      <AuthCard
        title="One more step"
        description="We couldn’t finish creating your account from Google."
      >
        <p className="text-sm leading-6 text-muted-foreground">
          Please{" "}
          <Link href={authRoutes.signUp} className="font-semibold text-primary hover:underline">
            sign up with your email
          </Link>{" "}
          instead.
        </p>
        {process.env.NODE_ENV !== "production" && (
          <p className="mt-4 border-t pt-4 font-mono text-xs leading-5 text-muted-foreground">
            Development only: Clerk returned status <b>{signUp.status ?? "null"}</b> and still wants{" "}
            <b>{missing.length > 0 ? missing.join(", ") : "nothing"}</b>. Turn that requirement off,
            or make it optional, in the Clerk dashboard under User &amp; authentication.
          </p>
        )}
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Almost there" description="Tell us your name to finish creating your account.">
      <FormAlert message={alert ?? globalMessage(clerkErrors)} />
      <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
        <Field
          label="Full name"
          autoComplete="name"
          value={fullName}
          onChange={(event) => {
            setFullName(event.target.value);
            setError(null);
          }}
          error={error}
          autoFocus
        />
        <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />}
          Finish
        </Button>
      </form>
    </AuthCard>
  );
}
