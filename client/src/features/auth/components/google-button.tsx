"use client";

import { useAuth, useSignIn } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { authRoutes } from "@/config/clerk";
import { useAfterAuthPath } from "@/features/auth/hooks/use-finish-auth";
import { callMessage } from "@/features/auth/lib/clerk-errors";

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
      {redirecting && <Loader2 className="animate-spin" />}
      Continue with Google
    </Button>
  );
}
