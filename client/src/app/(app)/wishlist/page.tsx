import type { Metadata } from "next";

import { WishlistPage } from "@/features/wishlist";

export const metadata: Metadata = {
  title: "Shortlist",
  description: "Cars you are thinking about, with price alerts.",
};

export default function Page() {
  return <WishlistPage />;
}
