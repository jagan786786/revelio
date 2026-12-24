import Link from "next/link";
import type { ReactNode } from "react";

import { siteConfig } from "@/config/site";

/** Change it with the text: it is how a reader sees that something is new. */
export const UPDATED = "24 December 2026";

/** One column to read, without the app's navigation: these pages are open to everyone. */
export function LegalDocument({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main id="main" className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <Link href="/" className="text-sm font-semibold text-primary hover:underline">
        {siteConfig.name}
      </Link>
      <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-[1.75rem]">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Last changed on {UPDATED}</p>
      <div className="mt-6 space-y-6 text-[15px] leading-7">{children}</div>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="mt-2 space-y-2 [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </section>
  );
}
