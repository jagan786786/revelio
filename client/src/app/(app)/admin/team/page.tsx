import type { Metadata } from "next";

import { AdminTeamPage } from "@/features/admin-team";

export const metadata: Metadata = { title: "Team", robots: { index: false } };

export default function Page() {
  return <AdminTeamPage />;
}
