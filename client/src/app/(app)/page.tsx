import type { Metadata } from "next";

import { HomePage } from "@/features/home";

export const metadata: Metadata = {
  title: "On-road car prices near you",
  description:
    "What a new car really costs on the road in your area, which showroom sells it for less, and what a dealer may not charge.",
};

export default function Page() {
  return <HomePage />;
}
