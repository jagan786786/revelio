import type { Metadata } from "next";

import { NegotiationPackScreen } from "@/components/fairquote-app";

export const metadata: Metadata = {
  title: "Negotiation pack",
  description: "A shareable summary and calm script to take to the showroom.",
};

export default function Page() {
  return <NegotiationPackScreen />;
}
