import type { Metadata } from "next";

import { AdminPricesPage } from "@/features/admin-prices";

export const metadata: Metadata = {
  title: "Publish prices",
  robots: { index: false },
};

export default function Page() {
  return <AdminPricesPage />;
}
