"use client";

import { CalendarDays, FileCheck2, IndianRupee, LogOut, Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSignOut } from "@/hooks/use-sign-out";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { initialsOf, type SignedInSession } from "@/providers/session-store";
import { useWorkspace } from "@/providers/workspace-store";

const memberSinceFormat = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" });

/** Who's signed in, what they've done here, and the way out. */
export function AccountCard({ session }: { session: SignedInSession }) {
  const workspace = useWorkspace();
  const { quoteCheck } = useQuoteCheck();
  const signOut = useSignOut();
  const { profile } = session;

  const facts = [
    { icon: IndianRupee, label: "Price checks", value: String(workspace.history.length) },
    { icon: FileCheck2, label: "Quotes audited", value: quoteCheck ? "1" : "0" },
    {
      icon: CalendarDays,
      label: "Member since",
      value: memberSinceFormat.format(new Date(session.memberSince)),
    },
  ];

  return (
    <section
      aria-label="Your account"
      className="overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      <div className="h-20 bg-gradient-to-r from-ink via-[oklch(0.33_0.11_262)] to-primary" />
      <div className="px-5 pb-5 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-end gap-4">
            <span className="-mt-10 flex size-20 shrink-0 items-center justify-center rounded-2xl border-4 border-card bg-primary text-2xl font-extrabold text-primary-foreground shadow-md">
              {initialsOf(profile.name)}
            </span>
            <div className="min-w-0 pb-1 pt-3">
              <p className="truncate text-xl font-extrabold">{profile.name}</p>
              <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                <Mail className="size-3.5 shrink-0" aria-hidden />
                {profile.email}
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={signOut} className="sm:mb-1">
            <LogOut />
            Sign out
          </Button>
        </div>
        <dl className="mt-5 grid grid-cols-3 divide-x rounded-lg border bg-muted/30">
          {facts.map(({ icon: Icon, label, value }) => (
            <div key={label} className="px-3 py-3 text-center sm:px-4">
              <dt className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                <Icon className="hidden size-3.5 sm:block" aria-hidden />
                {label}
              </dt>
              <dd className="mt-1 truncate text-base font-extrabold tabular-nums sm:text-lg">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
