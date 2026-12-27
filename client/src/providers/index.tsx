"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useState, type ReactNode } from "react";

import { isNotCovered } from "@/services/fairquote";
import { QuoteCheckProvider } from "./quote-check-provider";
import { StorageOwnerSync } from "./storage-owner-sync";

// Toasts only ever follow a user action, so the toast UI loads after hydration instead of
// sitting in every page's critical JavaScript.
const Toaster = dynamic(() => import("@/components/ui/sonner").then((mod) => mod.Toaster), {
  ssr: false,
});

/**
 * App-wide providers only (Provider pattern): the query cache (server state), URL state
 * (nuqs), the current quote check, toasts, and keeping browser storage owned by the
 * signed-in user. Feature state stays in its feature.
 */
export function Providers({ children }: { children: ReactNode }) {
  // One cache per browser tab, created once (not per render, not shared between users).
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            refetchOnWindowFocus: false,
            // "We have no price there" is an answer: asking again only delays it.
            retry: (failures, error) => failures < 3 && !isNotCovered(error),
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <StorageOwnerSync />
      <NuqsAdapter>
        <QuoteCheckProvider>
          {children}
          <Toaster position="top-center" richColors closeButton />
        </QuoteCheckProvider>
      </NuqsAdapter>
    </QueryClientProvider>
  );
}
