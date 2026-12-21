import type { Metadata } from "next";

import { AdminOffersPage } from "@/features/admin-offers";

export const metadata: Metadata = {
  title: "Record showroom quotes",
  robots: { index: false },
};

export default function Page() {
  return <AdminOffersPage />;
}
