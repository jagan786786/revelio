import { AdminPage } from "@/features/admin-shell";
import { ImportPrices } from "./components/import-prices";
import { PriceHistory } from "./components/price-history";
import { PublishPriceForm } from "./components/publish-price-form";

/** Admin: publish manufacturer prices, and see and fix the ones published. */
export function AdminPricesPage() {
  return (
    <AdminPage
      title="Publish ex-showroom prices"
      description="Manufacturer price changes go live for every buyer from their start date."
      permission="prices:publish"
    >
      <PublishPriceForm />
      <ImportPrices />
      <PriceHistory />
    </AdminPage>
  );
}
