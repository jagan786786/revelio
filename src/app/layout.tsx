import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { AppFrame } from "@/components/fairquote-app";
import "./globals.css";

const description =
  "Check a dealer's car quote against fair prices, local showrooms, and the charges you can refuse.";

export const metadata: Metadata = {
  title: {
    default: "FairQuote — Buy your next car with confidence",
    template: "%s · FairQuote",
  },
  description,
  openGraph: {
    title: "FairQuote — Buy your next car with confidence",
    description,
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/favicon.ico" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body>
        <AppFrame>{children}</AppFrame>
      </body>
    </html>
  );
}
