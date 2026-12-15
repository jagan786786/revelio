import type { Metadata } from "next";

import { SettingsPage } from "@/features/settings";

export const metadata: Metadata = {
  title: "Settings",
  description: "Your profile, buying preferences, notifications and data.",
};

export default function Page() {
  return <SettingsPage />;
}
