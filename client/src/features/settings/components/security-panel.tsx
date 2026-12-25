"use client";

import { UserProfile } from "@clerk/nextjs";
import { KeyRound } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { clerkAppearance } from "@/config/clerk";

/**
 * Everything about signing in, handled by Clerk's own account manager: email addresses,
 * password, linked Google account, two-step verification and the devices you're signed in
 * on (each one can be signed out).
 */
export function SecurityPanel() {
  return (
    <SectionCard
      id="sign-in-security"
      icon={KeyRound}
      title="Sign-in and security"
      description="Email, password, Google, two-step verification and your signed-in devices."
      bodyClassName="p-0 sm:p-0 [&_.cl-rootBox]:w-full [&_.cl-rootBox]:min-w-0 [&_.cl-cardBox]:w-full [&_.cl-cardBox]:min-w-0 [&_.cl-cardBox]:max-w-none [&_.cl-cardBox]:rounded-none [&_.cl-cardBox]:border-0 [&_.cl-cardBox]:shadow-none"
    >
      {/* FairQuote issues no per-user API keys, so Clerk's page for them would only confuse. */}
      <UserProfile routing="hash" appearance={clerkAppearance} apiKeysProps={{ hide: true }} />
    </SectionCard>
  );
}
