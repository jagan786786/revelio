"use client";

import { UserProfile } from "@clerk/nextjs";
import { CheckCircle2, KeyRound, Loader2, Server, XCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { SectionCard } from "@/components/shared/section-card";
import { clerkAppearance } from "@/config/clerk";
import { getApiMe, isLiveApi, type ApiMe } from "@/services/fairquote";

type ApiCheck =
  | { state: "off" }
  | { state: "checking" }
  | { state: "ok"; me: ApiMe }
  | { state: "failed"; message: string };

/** Asks the FairQuote API who it thinks we are, proving the session works end to end. */
function useApiCheck(): ApiCheck {
  const [check, setCheck] = useState<ApiCheck>(
    isLiveApi() ? { state: "checking" } : { state: "off" },
  );
  useEffect(() => {
    if (!isLiveApi()) return;
    let active = true;
    getApiMe()
      .then((me) => {
        if (active && me) setCheck({ state: "ok", me });
      })
      .catch((error: unknown) => {
        if (active) setCheck({ state: "failed", message: (error as Error).message });
      });
    return () => {
      active = false;
    };
  }, []);
  return check;
}

/**
 * Everything about signing in, handled by Clerk's own account manager: email addresses,
 * password, linked Google account, two-step verification and the devices you're signed in
 * on (each one can be signed out). Above it, whether the FairQuote API accepts this session.
 */
export function SecurityPanel() {
  const check = useApiCheck();

  return (
    <div className="space-y-4">
      <SectionCard
        id="api-session"
        icon={Server}
        tone={check.state === "failed" ? "danger" : check.state === "ok" ? "success" : "neutral"}
        title="FairQuote API session"
        description="Each request to the API carries a session token that expires within a minute and is renewed automatically."
      >
        {check.state === "off" && (
          <p className="text-sm text-muted-foreground">
            This app is running on demo data, so it doesn’t call the API.
          </p>
        )}
        {check.state === "checking" && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Checking your session with the API…
          </p>
        )}
        {check.state === "ok" && (
          <p className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="size-4 text-success" aria-hidden />
            Accepted as{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{check.me.userId}</code>
            {check.me.role === "admin" && " (admin)"}
          </p>
        )}
        {check.state === "failed" && (
          <p className="flex items-center gap-2 text-sm text-danger">
            <XCircle className="size-4" aria-hidden />
            {check.message}
          </p>
        )}
      </SectionCard>

      <SectionCard
        id="sign-in-security"
        icon={KeyRound}
        title="Sign-in and security"
        description="Email, password, Google, two-step verification and your signed-in devices."
        bodyClassName="p-0 sm:p-0 [&_.cl-rootBox]:w-full [&_.cl-cardBox]:w-full [&_.cl-cardBox]:max-w-none [&_.cl-cardBox]:rounded-none [&_.cl-cardBox]:border-0 [&_.cl-cardBox]:shadow-none"
      >
        <UserProfile routing="hash" appearance={clerkAppearance} />
      </SectionCard>
    </div>
  );
}
