import { PageHeader } from "@/components/shared/page-header";
import { AdminGate } from "./components/admin-gate";
import { PublishPriceForm } from "./components/publish-price-form";

/** Server shell: static header; the gate and form run in the browser. */
export function AdminPricesPage() {
  return (
    <>
      <PageHeader
        title="Publish ex-showroom prices"
        description="Manufacturer price changes go live for every buyer from their start date."
      />
      <AdminGate>
        <PublishPriceForm />
      </AdminGate>
    </>
  );
}
