"use client";

import type { ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { QuoteCheckProvider } from "./quote-check-provider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QuoteCheckProvider>
      {children}
      <Toaster position="top-center" richColors closeButton />
    </QuoteCheckProvider>
  );
}
