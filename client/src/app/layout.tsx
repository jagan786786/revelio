import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { ClerkProvider } from "@clerk/nextjs";

import { clerkAppearance } from "@/config/clerk";
import { apiBaseUrl } from "@/config/api-base-url";
import { siteConfig } from "@/config/site";
import { Providers } from "@/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${siteConfig.name} — ${siteConfig.tagline}`,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  openGraph: {
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
    siteName: siteConfig.name,
    locale: "en_IN",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#10223d",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth">
      <head>
        {/* The connection to the API is ready by the time a page asks for its first price. */}
        {apiBaseUrl && (
          <link rel="preconnect" href={new URL(apiBaseUrl).origin} crossOrigin="anonymous" />
        )}
        <link
          rel="preload"
          href="/fonts/archivo-text.v1.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="flex min-h-dvh flex-col">
        <ClerkProvider appearance={clerkAppearance}>
          <Providers>
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:shadow"
            >
              Skip to content
            </a>
            {children}
          </Providers>
        </ClerkProvider>
      </body>
    </html>
  );
}
