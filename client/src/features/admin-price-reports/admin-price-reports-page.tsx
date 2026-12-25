import { AdminPage } from "@/features/admin-shell";
import { ReportsScreen } from "./components/reports-screen";

/** Staff: amounts that buyers say are wrong. */
export function AdminPriceReportsPage() {
  return (
    <AdminPage
      title="Reported prices"
      description="Amounts buyers say are wrong. Fix the price or quote first, then answer: the buyer reads it."
      permission="price-reports:manage"
    >
      <ReportsScreen />
    </AdminPage>
  );
}
