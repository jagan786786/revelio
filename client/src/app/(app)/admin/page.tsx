import type { Metadata } from "next";

import { AdminHomePage } from "@/features/admin-home";

export const metadata: Metadata = { title: "Admin home", robots: { index: false } };

export default function Page() {
  return <AdminHomePage />;
}
