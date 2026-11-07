import type { Metadata } from "next";

import { NegotiationPackPage } from "@/features/negotiation-pack/negotiation-pack-page";

export const metadata: Metadata = {
  title: "Negotiation pack",
  description: "A shareable summary and calm script to take to the showroom.",
};

export default function Page() {
  return <NegotiationPackPage />;
}
