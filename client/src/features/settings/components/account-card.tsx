"use client";

import { CalendarDays, FileCheck2, IndianRupee, LogOut, Mail, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { initialsOf } from "@/features/account/lib/preferences";
import type { Account } from "@/features/account/hooks/use-account";
import { useWorkspace } from "@/providers/workspace-store";

const memberSinceFormat = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" });

/** Who's signed in, what they've done here, and the way out. */
export function AccountCard({ account }: { account: Account }) {
  const workspace = useWorkspace();
  const { quoteCheck } = useQuoteCheck();
  const signOut = useSignOut();

  const facts = [
    { icon: IndianRupee, label: "Price checks", value: String(workspace.history.length) },
    { icon: FileCheck2, label: "Quotes audited", value: quoteCheck ? "1" : "0" },
    {
      icon: CalendarDays,
      label: "Member since",
      value: account.createdAt ? memberSinceFormat.format(account.createdAt) : "—",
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
            {account.imageUrl ? (
              <img
                src={account.imageUrl}
                alt=""
                className="-mt-10 size-20 shrink-0 rounded-2xl border-4 border-card object-cover shadow-md"
              />
            ) : (
              <span className="-mt-10 flex size-20 shrink-0 items-center justify-center rounded-2xl border-4 border-card bg-primary text-2xl font-extrabold text-primary-foreground shadow-md">
                {initialsOf(account.fullName)}
              </span>
            )}
            <div className="min-w-0 pb-1 pt-3">
              <p className="truncate text-xl font-extrabold">{account.fullName}</p>
              <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                <Mail className="size-3.5 shrink-0" aria-hidden />
                {account.email}
              </p>
              <p className="mt-1 flex flex-wrap gap-1.5">
                {account.providers.includes("google") && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
                    Google linked
                  </span>
                )}
                {account.twoFactorEnabled && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success">
                    <ShieldCheck className="size-3" aria-hidden />
                    Two-step on
                  </span>
                )}
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={() => void signOut()} className="sm:mb-1">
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
