"use client";

import { TaskResetPassword, TaskSetupMFA, useSession } from "@clerk/nextjs";
import { Loader2 } from "lucide-react";

import { authRoutes } from "@/config/clerk";
import { AuthCard } from "./components/form-parts";

/**
 * A session can be created but held as "pending" until the buyer does something the
 * account requires: set up two-step verification, or replace a password found in a data
 * breach. Clerk's own components handle those steps; the API refuses pending sessions.
 */
export function SessionTasks() {
  const { session, isLoaded } = useSession();
  const task = session?.currentTask?.key;

  if (!isLoaded) {
    return <Loader2 className="size-6 animate-spin text-primary" aria-label="Loading" />;
  }
  if (task === "setup-mfa") {
    return (
      <AuthCard
        title="Turn on two-step verification"
        description="Your account requires it before you continue."
      >
        <TaskSetupMFA redirectUrlComplete={authRoutes.afterAuth} />
      </AuthCard>
    );
  }
  if (task === "reset-password") {
    return (
      <AuthCard
        title="Choose a new password"
        description="For your safety, please replace your current password."
      >
        <TaskResetPassword redirectUrlComplete={authRoutes.afterAuth} />
      </AuthCard>
    );
  }
  return (
    <AuthCard title="You’re all set" description="There’s nothing left to do.">
      <a href={authRoutes.afterAuth} className="font-semibold text-primary hover:underline">
        Go to your dashboard
      </a>
    </AuthCard>
  );
}
