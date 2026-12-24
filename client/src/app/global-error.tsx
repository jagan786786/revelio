"use client";

import { ErrorFallback } from "@/components/shared/error-fallback";
import "./globals.css";

/** Replaces the whole page when the root layout itself breaks, so it brings its own <html>. */
export default function GlobalError(props: Parameters<typeof ErrorFallback>[0]) {
  return (
    <html lang="en-IN">
      <body>
        <title>This page didn’t load</title>
        <ErrorFallback {...props} />
      </body>
    </html>
  );
}
