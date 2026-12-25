"use client";

import { useAuth, useSignIn } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authRoutes } from "@/config/clerk";
import { useAfterAuthPath } from "../hooks/use-finish-auth";
import { callMessage } from "../lib/clerk-errors";

/** Google's "G", from the Google identity brand guidelines. Only this button draws it. */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.57-5.17 3.57-8.88Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.08 7.95-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.26v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56V6.61H1.26a12 12 0 0 0 0 10.78l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.26 6.61l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}

/**
 * "Continue with Google". The same button works for new and returning users: Clerk signs
 * in an existing account, or turns the attempt into a sign-up and, if anything is missing,
 * sends the visitor to /sign-in/continue to finish.
 */
export function GoogleButton({ onError }: { onError: (message: string) => void }) {
  const { signIn } = useSignIn();
  const { isLoaded } = useAuth();
  const destination = useAfterAuthPath();
  const [redirecting, setRedirecting] = useState(false);

  const start = async () => {
    setRedirecting(true);
    const { error } = await signIn.sso({
      strategy: "oauth_google",
      redirectCallbackUrl: authRoutes.ssoCallback,
      redirectUrl: destination,
    });
    if (error) {
      setRedirecting(false);
      onError(callMessage(error) ?? "Google sign-in didn’t start. Please try again.");
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="h-11 w-full bg-card text-[15px]"
      disabled={!isLoaded || redirecting}
      onClick={() => void start()}
    >
      {redirecting ? <Loader2 className="animate-spin" /> : <GoogleLogo />}
      Continue with Google
    </Button>
  );
}
