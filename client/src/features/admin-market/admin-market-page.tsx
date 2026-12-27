import { AdminPage } from "@/features/admin-shell";
import { MarketReviews } from "./components/market-reviews";

/** Staff: prices far from what others ask for the same car. */
export function AdminMarketPage() {
  return (
    <AdminPage
      title="Unusual prices"
      description="Prices far from the usual one for the same car, city, buyer and payment. They count until you leave them out. Nothing here changes the price itself."
      permission="market:review"
    >
      <MarketReviews />
    </AdminPage>
  );
}
