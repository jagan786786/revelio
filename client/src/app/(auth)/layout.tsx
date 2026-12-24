import { BadgeCheck, FileCheck2, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";

import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  // Sign-in pages have nothing to rank for, and shouldn't show up in search results.
  robots: { index: false, follow: false },
};

const points = [
  { icon: BadgeCheck, text: "The fair on-road price for your car and pincode" },
  { icon: FileCheck2, text: "Every line of a dealer’s quote checked" },
  { icon: ShieldCheck, text: "Shared with a showroom only when you ask" },
];

/** Sign-in and sign-up: the brand on the left (desktop), the form on the desk background. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-ink via-[oklch(0.3_0.09_262)] to-primary p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-32 bottom-0 size-[30rem] rounded-full bg-[oklch(0.65_0.17_260/0.35)] blur-3xl"
        />
        <a href={siteConfig.websiteUrl ?? "/"} className="relative flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-black shadow-[inset_0_-2px_0_rgb(0_0_0/0.2)]">
            FQ
          </span>
          <span className="font-display text-[15px] uppercase tracking-[0.08em]">
            {siteConfig.name}
          </span>
        </a>
        <div className="relative max-w-md">
          <h2 className="font-display text-[2rem] leading-tight">
            Know the number before the showroom gives you theirs.
          </h2>
          <ul className="mt-8 space-y-3.5">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-white/80">
                <Icon className="size-5 shrink-0 text-[oklch(0.8_0.11_255)]" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/55">
          Prices for {siteConfig.region}, {siteConfig.state}.
        </p>
      </aside>
      <main id="main" className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-black text-primary-foreground">
            FQ
          </span>
          <span className="font-display text-[15px] uppercase tracking-[0.08em]">
            {siteConfig.name}
          </span>
        </div>
        {children}
      </main>
    </div>
  );
}
