import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { business } from "@/config/business";
import { Terms } from "@/features/legal";

export const metadata: Metadata = { title: "Terms of use" };

export default function Page() {
  if (!business) notFound();
  return <Terms business={business} />;
}
