import type { Metadata } from "next";

import { AdminRulesPage } from "@/features/admin-rules";

export const metadata: Metadata = { title: "Tax and insurance", robots: { index: false } };

export default function Page() {
  return <AdminRulesPage />;
}
