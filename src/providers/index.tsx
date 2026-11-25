"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";

import { QuoteCheckProvider } from "./quote-check-provider";

// Toasts only ever follow a user action, so the toast UI loads after hydration instead of
// sitting in every page's critical JavaScript.
const Toaster = dynamic(() => import("@/components/ui/sonner").then((mod) => mod.Toaster), {
  ssr: false,
});

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QuoteCheckProvider>
      {children}
      <Toaster position="top-center" richColors closeButton />
    </QuoteCheckProvider>
  );
}
