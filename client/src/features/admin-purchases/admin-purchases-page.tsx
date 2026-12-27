import { AdminPage } from "@/features/admin-shell";
import { PurchaseReviews } from "./components/purchase-reviews";

/** Staff: what buyers say they paid, before it counts. */
export function AdminPurchasesPage() {
  return (
    <AdminPage
      title="Paid prices"
      description="What buyers say they paid. Compare it with the invoice first: only an approved one counts. You don’t see who sent it."
      permission="purchase-reports:review"
    >
      <PurchaseReviews />
    </AdminPage>
  );
}
