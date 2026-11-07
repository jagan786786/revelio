import type { Metadata } from "next";

import { ProfilePage } from "@/features/profile/profile-page";

export const metadata: Metadata = {
  title: "Your profile",
  description: "Track your quote checks and contribute prices for the next buyer.",
};

export default function Page() {
  return <ProfilePage />;
}
