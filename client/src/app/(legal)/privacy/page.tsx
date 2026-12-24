import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { business } from "@/config/business";
import { PrivacyPolicy } from "@/features/legal";

export const metadata: Metadata = { title: "Privacy policy" };

export default function Page() {
  if (!business) notFound();
  return <PrivacyPolicy business={business} />;
}
