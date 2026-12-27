import type { Metadata } from "next";

import { LocationPage } from "@/features/place";

export const metadata: Metadata = {
  title: "Your location",
  description: "Choose where you are buying your car.",
};

export default function Page() {
  return <LocationPage />;
}
