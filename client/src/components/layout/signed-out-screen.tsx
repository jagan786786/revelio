"use client";

import { ArrowRight, LogIn, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";
import { sessionActions } from "@/providers/session-store";

/**
 * Shown in place of the app after signing out. Sign-in belongs to the FairQuote website;
 * until it exists, the buyer can start a fresh demo account here.
 */
export function SignedOutScreen() {
  return (
    <main
      id="main"
      className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-ink via-[oklch(0.3_0.09_262)] to-primary px-4 py-12"
    >
      <div className="w-full max-w-md rounded-2xl bg-card p-8 text-center shadow-2xl duration-300 animate-in fade-in zoom-in-95 motion-reduce:animate-none">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary text-lg font-black text-primary-foreground">
          FQ
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight">You’re signed out</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Your profile and price checks were removed from this device. Sign in on the{" "}
          {siteConfig.name} website to pick up where you left off.
        </p>
        <div className="mt-6 space-y-2">
          {siteConfig.websiteUrl && (
            <Button asChild size="lg" className="w-full">
              <a href={siteConfig.websiteUrl}>
                <LogIn />
                Sign in on {siteConfig.name}
              </a>
            </Button>
          )}
          <Button
            size="lg"
            variant={siteConfig.websiteUrl ? "outline" : "default"}
            className="w-full"
            onClick={sessionActions.signInDemo}
          >
            Continue with a demo account
            <ArrowRight />
          </Button>
        </div>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 text-success" aria-hidden />
          We never share your details with dealers.
        </p>
      </div>
    </main>
  );
}
