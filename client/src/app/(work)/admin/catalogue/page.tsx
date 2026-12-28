import type { Metadata } from "next";

import { AdminCataloguePage } from "@/features/admin-catalogue";

export const metadata: Metadata = { title: "Showrooms and cars", robots: { index: false } };

export default function Page() {
  return <AdminCataloguePage />;
}
