import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Logo } from "@/components/layout/logo";

export const metadata: Metadata = {
  // Sign-in pages have nothing to rank for, and shouldn't show up in search results.
  robots: { index: false, follow: false },
};

const points = [
  "The fair on-road price for your car and pincode",
  "Every line of a dealer’s quote checked",
  "Your number goes to a showroom only when you choose it",
];

/** Sign-in and sign-up: what an account is for on a road sign (desktop), the form beside it. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <aside className="hidden bg-sign p-3 text-white lg:block">
        <div className="flex h-full flex-col justify-between rounded-3xl border-[3px] border-white/90 p-10 xl:p-14">
          <div>
            <Logo />
          </div>
          <div className="max-w-lg">
            <h2 className="font-display text-balance text-[2.4rem] leading-[1.05] xl:text-[3.2rem]">
              Know the number before the showroom gives you theirs.
            </h2>
            <ul className="mt-8 border-t border-white/30">
              {points.map((text) => (
                <li key={text} className="border-b border-white/30 py-3.5 text-lg">
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <p lang="hi-Latn" className="font-hand text-2xl text-stone">
            Har rupaye ka hisaab.
          </p>
        </div>
      </aside>
      <main id="main" className="flex flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="mb-8 lg:hidden">
          <Logo />
        </div>
        {children}
      </main>
    </div>
  );
}
