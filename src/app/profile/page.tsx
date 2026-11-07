import type { Metadata } from "next";

import { ProfileScreen } from "@/components/fairquote-app";

export const metadata: Metadata = {
  title: "Your profile",
  description: "Track your quote checks and contribute prices for the next buyer.",
};

export default function Page() {
  return <ProfileScreen />;
}
