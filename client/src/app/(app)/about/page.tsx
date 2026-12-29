import type { Metadata } from "next";

import { AboutPage } from "@/features/about";

export const metadata: Metadata = {
  title: "About us",
  description:
    "Why we made FairQuote, what buyers can count on, and what we do and don’t do with a car’s price.",
};

export default function Page() {
  return <AboutPage />;
}
