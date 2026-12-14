"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";

import { authRoutes } from "@/config/clerk";
import { useFinishAuth } from "@/features/auth/hooks/use-finish-auth";

/**
 * Where Google sends the visitor back. Clerk finishes the OAuth exchange here, then:
 * signed in → into the app; needs another sign-in step → /sign-in; a new account that's
 * missing details → /sign-in/continue.
 */
export function SsoCallback() {
  const router = useRouter();
  const finish = useFinishAuth();

  return (
    <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground" role="status">
      <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
      Signing you in…
      <HandleSSOCallback
        navigateToApp={finish}
        navigateToSignIn={() => router.push(authRoutes.signIn)}
        navigateToSignUp={() => router.push(authRoutes.continueSignUp)}
      />
    </div>
  );
}
