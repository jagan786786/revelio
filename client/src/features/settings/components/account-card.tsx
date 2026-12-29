"use client";

import { LogOut, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSignOut } from "@/features/auth";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { initialsOf } from "@/features/account";
import type { Account } from "@/features/account";
import { usePriceHistory } from "@/providers/price-history";

const memberSinceFormat = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" });

/** Who's signed in, what they've done here, and the way out. */
export function AccountCard({ account }: { account: Account }) {
  const { history } = usePriceHistory();
  const { quoteCheck } = useQuoteCheck();
  const signOut = useSignOut();

  const facts = [
    { label: "Price checks", value: String(history.length) },
    { label: "Quotes checked", value: quoteCheck ? "1" : "0" },
    {
      label: "Member since",
      value: account.createdAt ? memberSinceFormat.format(account.createdAt) : "—",
    },
  ];

  return (
    <section
      aria-label="Your account"
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-4 rounded-xl border bg-card p-4 shadow-sm sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:gap-x-8"
    >
      <div className="flex min-w-0 items-center gap-4">
        {account.imageUrl ? (
          <img
            src={account.imageUrl}
            alt=""
            className="size-14 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-extrabold text-primary-foreground">
            {initialsOf(account.fullName)}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-lg font-extrabold">{account.fullName}</p>
          <p className="truncate text-sm text-muted-foreground" title={account.email}>
            {account.email}
          </p>
          <p className="mt-1 flex flex-wrap gap-1.5 empty:hidden">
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
      <dl className="flex gap-6 border-t pt-3 max-lg:order-last max-lg:col-span-full lg:gap-8 lg:border-0 lg:pt-0">
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Button variant="outline" onClick={() => void signOut()}>
        <LogOut />
        {/* On a phone the address needs the room. */}
        <span className="max-sm:sr-only">Sign out</span>
      </Button>
    </section>
  );
}
